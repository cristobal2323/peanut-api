"""Dataset de trufas: una carpeta por perro, con división por identidad."""
import random
from pathlib import Path

from PIL import Image
from torch.utils.data import Dataset

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def scan_identities(data_dir: str, min_images: int = 2) -> dict[str, list[Path]]:
    root = Path(data_dir)
    if not root.is_dir():
        raise FileNotFoundError(f"No existe el directorio de datos: {root}")
    identities = {}
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        images = sorted(f for f in folder.iterdir() if f.suffix.lower() in IMAGE_EXTS)
        if len(images) >= min_images:
            identities[folder.name] = images
    return identities


def split_identities(identities: dict[str, list[Path]], val_fraction: float, seed: int):
    """Separa perros completos: los de validación nunca se ven al entrenar."""
    names = sorted(identities)
    random.Random(seed).shuffle(names)
    n_val = max(2, round(len(names) * val_fraction))
    if len(names) - n_val < 2:
        raise ValueError(
            f"Se necesitan al menos 4 perros con 2+ fotos cada uno; hay {len(names)}."
        )
    val, train = names[:n_val], names[n_val:]
    return {n: identities[n] for n in train}, {n: identities[n] for n in val}


class NoseDataset(Dataset):
    def __init__(self, identities: dict[str, list[Path]], transform):
        self.classes = sorted(identities)
        self.samples = [
            (path, label)
            for label, name in enumerate(self.classes)
            for path in identities[name]
        ]
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        path, label = self.samples[index]
        with Image.open(path) as img:
            return self.transform(img.convert("RGB")), label
