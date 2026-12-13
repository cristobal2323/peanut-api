"""TrufaNet: red de embeddings biométricos para trufas (narices) caninas."""
import math

import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision import models, transforms

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

_BACKBONES = {
    "resnet18": (models.resnet18, models.ResNet18_Weights.IMAGENET1K_V1),
    "resnet50": (models.resnet50, models.ResNet50_Weights.IMAGENET1K_V2),
}


def pick_device(name: str = "auto") -> torch.device:
    if name != "auto":
        return torch.device(name)
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


class TrufaNet(nn.Module):
    """Backbone convolucional + proyección a un embedding L2-normalizado."""

    def __init__(self, arch: str = "resnet18", embedding_size: int = 512, pretrained: bool = True):
        super().__init__()
        if arch not in _BACKBONES:
            raise ValueError(f"Arquitectura no soportada: {arch}")
        factory, weights = _BACKBONES[arch]
        backbone = factory(weights=weights if pretrained else None)
        features = backbone.fc.in_features
        backbone.fc = nn.Identity()
        self.arch = arch
        self.embedding_size = embedding_size
        self.backbone = backbone
        self.head = nn.Sequential(
            nn.Dropout(0.2),
            nn.Linear(features, embedding_size),
            nn.BatchNorm1d(embedding_size),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return F.normalize(self.head(self.backbone(x)), dim=1)


class ArcFaceHead(nn.Module):
    """Additive angular margin (ArcFace). Solo se usa durante el entrenamiento."""

    def __init__(self, embedding_size: int, num_classes: int, scale: float = 30.0, margin: float = 0.3):
        super().__init__()
        self.scale = scale
        self.margin = margin
        self.weight = nn.Parameter(torch.empty(num_classes, embedding_size))
        nn.init.xavier_uniform_(self.weight)

    def forward(self, embeddings: torch.Tensor, labels: torch.Tensor) -> torch.Tensor:
        cosine = F.linear(embeddings, F.normalize(self.weight, dim=1)).clamp(-1 + 1e-7, 1 - 1e-7)
        theta = torch.acos(cosine)
        target = F.one_hot(labels, cosine.size(1)).bool()
        # Solo se aplica el margen mientras theta + m <= pi (evita gradientes invertidos).
        with_margin = torch.where(theta + self.margin <= math.pi, torch.cos(theta + self.margin), cosine)
        return self.scale * torch.where(target, with_margin, cosine)


def build_transforms(image_size: int = 224, train: bool = False, augment: str = "base") -> transforms.Compose:
    normalize = transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD)
    if train and augment == "strong":
        # Simula capturas reales de celular: encuadre variable, ángulo, luz, desenfoque y
        # oclusiones parciales. Sigue sin flip horizontal (un espejo sería otra identidad).
        return transforms.Compose([
            transforms.RandomResizedCrop(image_size, scale=(0.5, 1.0), ratio=(0.8, 1.25)),
            transforms.RandomRotation(20),
            transforms.RandomPerspective(distortion_scale=0.2, p=0.3),
            transforms.ColorJitter(brightness=0.4, contrast=0.4, saturation=0.3, hue=0.02),
            transforms.RandomGrayscale(p=0.1),
            transforms.RandomApply([transforms.GaussianBlur(5, sigma=(0.1, 2.0))], p=0.3),
            transforms.ToTensor(),
            normalize,
            transforms.RandomErasing(p=0.3, scale=(0.02, 0.15)),
        ])
    if train:
        # Sin flip horizontal: el patrón de la trufa no es simétrico y un espejo sería otra identidad.
        return transforms.Compose([
            transforms.RandomResizedCrop(image_size, scale=(0.7, 1.0), ratio=(0.85, 1.18)),
            transforms.RandomRotation(12),
            transforms.ColorJitter(brightness=0.3, contrast=0.3, saturation=0.2),
            transforms.ToTensor(),
            normalize,
        ])
    return transforms.Compose([
        transforms.Resize(int(image_size * 256 / 224)),
        transforms.CenterCrop(image_size),
        transforms.ToTensor(),
        normalize,
    ])
