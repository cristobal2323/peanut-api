"""API de inferencia de TrufaNet: convierte una foto de trufa en un embedding.

Uso:
    uvicorn serve:app --host 127.0.0.1 --port 8000

Si no existe un modelo entrenado (TRUFANET_WEIGHTS), usa un ResNet18 preentrenado en
ImageNet como línea base: sirve para probar el flujo completo, NO como biometría real.
"""
import io
import os
from pathlib import Path

import torch
import torch.nn.functional as F
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from trufanet import TrufaNet, build_transforms, pick_device

WEIGHTS = Path(os.environ.get("TRUFANET_WEIGHTS", "weights/trufanet.pt"))
API_KEY = os.environ.get("TRUFANET_API_KEY")
MAX_BYTES = 10 * 1024 * 1024
BASELINE_VERSION = "baseline-resnet18-imagenet"
BASELINE_THRESHOLD = 0.85

device = pick_device(os.environ.get("TRUFANET_DEVICE", "auto"))

if WEIGHTS.exists():
    ckpt = torch.load(WEIGHTS, map_location="cpu", weights_only=True)
    model = TrufaNet(ckpt["arch"], ckpt["embedding_size"], pretrained=False)
    model.load_state_dict(ckpt["state_dict"])
    info = {
        "model_version": ckpt["model_version"],
        "embedding_size": ckpt["embedding_size"],
        "threshold": ckpt["threshold"],
        "trained": True,
        "metrics": ckpt.get("metrics"),
    }
    image_size = ckpt["image_size"]
else:
    model = TrufaNet("resnet18", 512, pretrained=True)
    model.head = torch.nn.Identity()  # las features de ResNet18 ya tienen 512 dimensiones
    info = {
        "model_version": BASELINE_VERSION,
        "embedding_size": 512,
        "threshold": BASELINE_THRESHOLD,
        "trained": False,
        "metrics": None,
    }
    image_size = 224

model.to(device).eval()
preprocess = build_transforms(image_size, train=False)
app = FastAPI(title="TrufaNet", version=info["model_version"])


@app.get("/health")
def health():
    return {"status": "ok", "device": str(device), **info}


@app.post("/embed")
async def embed(file: UploadFile = File(...), x_api_key: str | None = Header(default=None)):
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="API key inválida")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Imagen demasiado grande")
    try:
        image = Image.open(io.BytesIO(data)).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=422, detail="El archivo no es una imagen válida")
    with torch.no_grad():
        vector = F.normalize(model(preprocess(image).unsqueeze(0).to(device)), dim=1)[0]
    return {
        "embedding": vector.cpu().tolist(),
        "model_version": info["model_version"],
        "threshold": info["threshold"],
        "trained": info["trained"],
    }
