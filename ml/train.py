"""Entrena TrufaNet (backbone + ArcFace) y evalúa en perros no vistos.

Uso:
    python train.py --config configs/trufanet_r18.yaml
    python train.py --config configs/trufanet_r18.yaml --epochs 3 --data-dir data/synthetic
"""
import argparse
import os
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
import yaml
from torch.utils.data import DataLoader

from trufanet import ArcFaceHead, TrufaNet, build_transforms, pick_device
from trufanet.data import NoseDataset, scan_identities, split_identities
from trufanet.metrics import biometric_metrics

os.environ.setdefault("MLFLOW_DISABLE_AGENT_HINT", "1")
try:
    import mlflow
except ImportError:  # MLflow es opcional
    mlflow = None


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--config", default="configs/trufanet_r18.yaml")
    p.add_argument("--data-dir")
    p.add_argument("--extra-train-dir", action="append", dest="extra_train_dirs",
                   help="Carpeta adicional (una subcarpeta por individuo) que solo se usa para "
                        "entrenar; la validación sigue saliendo de --data-dir. Repetible.")
    p.add_argument("--epochs", type=int)
    p.add_argument("--batch-size", type=int)
    p.add_argument("--output")
    p.add_argument("--device")
    p.add_argument("--no-mlflow", action="store_true")
    return p.parse_args()


def load_config(args) -> dict:
    cfg = yaml.safe_load(Path(args.config).read_text())
    for key in ("data_dir", "extra_train_dirs", "epochs", "batch_size", "output", "device"):
        value = getattr(args, key)
        if value is not None:
            cfg[key] = value
    return cfg


@torch.no_grad()
def evaluate(model, loader, device) -> dict:
    model.eval()
    embeddings, labels = [], []
    for images, targets in loader:
        embeddings.append(model(images.to(device)).cpu().numpy())
        labels.append(targets.numpy())
    return biometric_metrics(np.concatenate(embeddings), np.concatenate(labels))


def main():
    args = parse_args()
    cfg = load_config(args)
    random.seed(cfg["seed"])
    np.random.seed(cfg["seed"])
    torch.manual_seed(cfg["seed"])
    device = pick_device(cfg["device"])

    identities = scan_identities(cfg["data_dir"], cfg["min_images_per_identity"])
    train_ids, val_ids = split_identities(identities, cfg["val_identity_fraction"], cfg["seed"])
    # Datos de otros dominios (caras, hocicos de ganado): suman identidades al entrenamiento
    # sin tocar la validación, que sigue midiendo solo sobre data_dir.
    for extra_dir in cfg.get("extra_train_dirs") or []:
        extra = scan_identities(extra_dir, cfg["min_images_per_identity"])
        tag = Path(extra_dir).name
        train_ids.update({f"{tag}/{name}": images for name, images in extra.items()})
        print(f"Extra (solo entrenamiento): {extra_dir} -> {len(extra)} identidades")
    size = cfg["image_size"]
    train_set = NoseDataset(train_ids, build_transforms(size, train=True, augment=cfg.get("augment", "base")))
    val_set = NoseDataset(val_ids, build_transforms(size, train=False))
    workers = cfg["num_workers"]
    train_loader = DataLoader(train_set, batch_size=cfg["batch_size"], shuffle=True, drop_last=True,
                              num_workers=workers, persistent_workers=workers > 0)
    val_loader = DataLoader(val_set, batch_size=cfg["batch_size"] * 2, num_workers=workers)
    print(f"Dispositivo: {device} | entrenamiento: {len(train_ids)} perros / {len(train_set)} fotos | "
          f"validación (no vistos): {len(val_ids)} perros / {len(val_set)} fotos")
    if len(train_loader) == 0:
        raise SystemExit("Muy pocas fotos de entrenamiento para el batch_size configurado.")

    model = TrufaNet(cfg["model"], cfg["embedding_size"], cfg["pretrained"]).to(device)
    head = ArcFaceHead(cfg["embedding_size"], len(train_set.classes),
                       cfg["arcface_scale"], cfg["arcface_margin"]).to(device)
    params = list(model.parameters()) + list(head.parameters())
    optimizer = torch.optim.AdamW(params, lr=cfg["lr"], weight_decay=cfg["weight_decay"])
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=cfg["lr"], total_steps=cfg["epochs"] * len(train_loader))

    version = f"trufanet-{cfg['model']}-{datetime.now(timezone.utc):%Y%m%d-%H%M}"
    output = Path(cfg["output"])
    output.parent.mkdir(parents=True, exist_ok=True)
    use_mlflow = mlflow is not None and not args.no_mlflow
    if use_mlflow:
        mlflow.set_tracking_uri("sqlite:///mlflow.db")
        mlflow.set_experiment(cfg["experiment"])
        mlflow.start_run(run_name=version)
        mlflow.log_params({**cfg, "device": str(device), "train_identities": len(train_ids),
                           "val_identities": len(val_ids)})

    best = None
    for epoch in range(1, cfg["epochs"] + 1):
        model.train()
        started, total_loss, correct, seen = time.time(), 0.0, 0, 0
        for images, targets in train_loader:
            images, targets = images.to(device), targets.to(device)
            logits = head(model(images), targets)
            loss = F.cross_entropy(logits, targets)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            scheduler.step()
            total_loss += loss.item() * len(targets)
            correct += (logits.argmax(1) == targets).sum().item()
            seen += len(targets)

        metrics = evaluate(model, val_loader, device)
        metrics.update(train_loss=total_loss / seen, train_acc=correct / seen)
        print(f"época {epoch:3d}/{cfg['epochs']} | loss {metrics['train_loss']:.3f} | "
              f"rank-1 {metrics['rank1']:.3f} | EER {metrics['eer']:.3f} | "
              f"TAR@FAR1% {metrics['tar_at_far_1']:.3f} | {time.time() - started:.0f}s")
        if use_mlflow:
            mlflow.log_metrics({k: v for k, v in metrics.items() if v == v}, step=epoch)

        # El mejor modelo se elige por EER en perros no vistos (menor es mejor).
        if best is None or metrics["eer"] < best["eer"]:
            best = {**metrics, "epoch": epoch}
            torch.save({
                "model_version": version,
                "arch": cfg["model"],
                "embedding_size": cfg["embedding_size"],
                "image_size": size,
                "threshold": metrics["threshold"],
                "metrics": best,
                "state_dict": model.state_dict(),
            }, output)

    print(f"\nMejor época: {best['epoch']} | rank-1 {best['rank1']:.3f} | EER {best['eer']:.3f} | "
          f"umbral {best['threshold']:.3f}\nModelo guardado en {output} ({version})")
    if use_mlflow:
        mlflow.log_artifact(str(output))
        mlflow.end_run()


if __name__ == "__main__":
    main()
