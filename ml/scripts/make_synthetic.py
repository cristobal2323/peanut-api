"""Genera un dataset sintético para probar el pipeline (NO sirve para biometría real).

Cada "perro" es una textura aleatoria propia; cada "foto" es esa textura con ruido,
desplazamiento y cambio de brillo.

    python scripts/make_synthetic.py --out data/synthetic --identities 40 --per-identity 8
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--out", default="data/synthetic")
    p.add_argument("--identities", type=int, default=40)
    p.add_argument("--per-identity", type=int, default=8)
    p.add_argument("--seed", type=int, default=0)
    args = p.parse_args()

    rng = np.random.default_rng(args.seed)
    for i in range(args.identities):
        folder = Path(args.out) / f"dog_{i:04d}"
        folder.mkdir(parents=True, exist_ok=True)
        base = rng.integers(0, 255, (24, 24), dtype=np.uint8)
        pattern = Image.fromarray(base).resize((288, 288), Image.NEAREST).filter(ImageFilter.GaussianBlur(3))
        for j in range(args.per_identity):
            dx, dy = rng.integers(0, 32, 2)
            crop = np.asarray(pattern.crop((dx, dy, dx + 256, dy + 256)), dtype=np.float32)
            crop = crop * rng.uniform(0.7, 1.2) + rng.normal(0, 12, crop.shape)
            img = Image.fromarray(np.clip(crop, 0, 255).astype(np.uint8)).convert("RGB")
            img.save(folder / f"{j:02d}.jpg", quality=88)
    print(f"{args.identities} identidades x {args.per_identity} fotos en {args.out}")


if __name__ == "__main__":
    main()
