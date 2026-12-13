"""Arma el set de entrenamiento del detector de nariz (formato YOLO).

Combina:
  1. Caras con caja de nariz anotada a mano (Kaggle cubeai/dog-nose-detection-for-yolov8).
  2. Fotos de perros de mayor resolución etiquetadas con un detector previo (pseudo-etiquetas),
     más recortes con zoom para cubrir el caso "primer plano de la trufa".

Uso:
    python scripts/build_nose_detector_set.py --teacher weights/yolo/nose-v0/weights/best.pt
"""
import argparse
import os
import random
import shutil
from pathlib import Path

from PIL import Image
from ultralytics import YOLO


def yolo_line(box, w, h):
    x1, y1, x2, y2 = box
    return f"0 {(x1 + x2) / 2 / w:.6f} {(y1 + y2) / 2 / h:.6f} {(x2 - x1) / w:.6f} {(y2 - y1) / h:.6f}\n"


def zoom_crop(img, box, rng):
    """Recorte cuadrado donde la nariz ocupa entre 25% y 85% del lado."""
    x1, y1, x2, y2 = box
    side = max(x2 - x1, y2 - y1) / rng.uniform(0.25, 0.85)
    side = min(side, img.width, img.height)
    if side < max(x2 - x1, y2 - y1) * 1.1:
        return None
    left = rng.uniform(max(0, x2 - side), min(x1, img.width - side))
    top = rng.uniform(max(0, y2 - side), min(y1, img.height - side))
    crop = img.crop((round(left), round(top), round(left + side), round(top + side)))
    scale = 384 / crop.width
    return crop.resize((384, 384), Image.LANCZOS), [(x1 - left) * scale, (y1 - top) * scale,
                                                    (x2 - left) * scale, (y2 - top) * scale]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--teacher", required=True, help="Detector previo para pseudo-etiquetar")
    p.add_argument("--faces", default="data/external/kaggle-dog-nose-detection-for-yolov8")
    p.add_argument("--raw", default="data/dogfacenet-large-raw", help="Una carpeta por perro")
    p.add_argument("--out", default="data/nose-detector-v1")
    p.add_argument("--min-conf", type=float, default=0.6)
    p.add_argument("--crops", type=int, default=2)
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()
    rng = random.Random(args.seed)
    out = Path(args.out)
    if out.exists():
        shutil.rmtree(out)
    for split in ("train", "val"):
        (out / "images" / split).mkdir(parents=True)
        (out / "labels" / split).mkdir(parents=True)
    counts = {"train": {"caras": 0, "completas": 0, "zoom": 0}, "val": {"caras": 0, "completas": 0, "zoom": 0}}

    faces = Path(args.faces).resolve()
    for src, split in (("train", "train"), ("valid", "val")):
        for img in sorted((faces / src / "images").glob("*.jpg")):
            label = faces / src / "labels" / f"{img.stem}.txt"
            if label.exists():
                os.symlink(img, out / "images" / split / f"face_{img.name}")
                shutil.copy(label, out / "labels" / split / f"face_{img.stem}.txt")
                counts[split]["caras"] += 1

    # Perros completos a validación (10%), para no mezclar fotos del mismo perro entre splits.
    dogs = sorted(d for d in Path(args.raw).iterdir() if d.is_dir())
    rng.shuffle(dogs)
    val_dogs = set(d.name for d in dogs[: len(dogs) // 10])
    files = sorted(f for d in dogs for f in d.glob("*.jpg"))
    teacher = YOLO(args.teacher)
    for start in range(0, len(files), 64):
        batch = files[start:start + 64]
        for f, result in zip(batch, teacher.predict([str(b) for b in batch], imgsz=640, conf=args.min_conf,
                                                    device="mps", verbose=False)):
            if len(result.boxes) != 1:  # sin nariz, o ambiguo (varios perros)
                continue
            box = result.boxes.xyxy[0].tolist()
            split = "val" if f.parent.name in val_dogs else "train"
            stem = f"{f.parent.name}_{f.stem}"
            with Image.open(f) as im:
                img = im.convert("RGB")
            os.symlink(f.resolve(), out / "images" / split / f"full_{stem}.jpg")
            (out / "labels" / split / f"full_{stem}.txt").write_text(yolo_line(box, img.width, img.height))
            counts[split]["completas"] += 1
            if min(box[2] - box[0], box[3] - box[1]) < 24:  # nariz demasiado chica para ampliar
                continue
            for k in range(args.crops):
                made = zoom_crop(img, box, rng)
                if made is None:
                    continue
                crop, cbox = made
                crop.save(out / "images" / split / f"zoom{k}_{stem}.jpg", quality=92)
                (out / "labels" / split / f"zoom{k}_{stem}.txt").write_text(yolo_line(cbox, 384, 384))
                counts[split]["zoom"] += 1

    Path(f"{out}.yaml").write_text(
        f"path: {out.resolve()}\ntrain: images/train\nval: images/val\nnc: 1\nnames: ['nose']\n")
    print(counts)


if __name__ == "__main__":
    main()
