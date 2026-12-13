"""API de inferencia de TrufaNet: convierte una foto de trufa en un embedding.

Uso:
    uvicorn serve:app --host 127.0.0.1 --port 8000

Si no existe un modelo entrenado (TRUFANET_WEIGHTS), usa un ResNet18 preentrenado en
ImageNet como línea base: sirve para probar el flujo completo, NO como biometría real.

Si existe un detector de nariz (TRUFANET_DETECTOR), la foto se recorta a la trufa antes del
embedding. Como el recorte cambia los embeddings, el nombre del detector forma parte de
`model_version`: al activarlo o cambiarlo hay que re-embeber las huellas guardadas.
"""
import io
import os
from pathlib import Path

import torch
import torch.nn.functional as F
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from trufanet import TrufaNet, build_transforms, pick_device

WEIGHTS = Path(os.environ.get("TRUFANET_WEIGHTS", "weights/trufanet.pt"))
DETECTOR = Path(os.environ.get("TRUFANET_DETECTOR", "weights/yolo/nose-v1/weights/best.pt"))
DETECTOR_MIN_CONF = float(os.environ.get("TRUFANET_DETECTOR_MIN_CONF", "0.4"))
CROP_MARGIN = 0.15  # borde extra alrededor de la caja, como fracción de su lado mayor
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

detector = None
if DETECTOR.exists():
    # Ultralytics instala paquetes por su cuenta si cree que faltan; un servicio no debe hacerlo.
    os.environ.setdefault("YOLO_AUTOINSTALL", "false")
    from ultralytics import YOLO  # import diferido: solo hace falta si hay detector

    detector = YOLO(str(DETECTOR))
    # .../<nombre>/weights/best.pt -> <nombre>; cualquier otra ruta usa el nombre del archivo.
    detector_name = DETECTOR.parent.parent.name if DETECTOR.parent.name == "weights" else DETECTOR.stem
    info["model_version"] = f"{info['model_version']}+{detector_name}"
info["detector"] = detector_name if detector else None


def crop_nose(image: Image.Image) -> tuple[Image.Image, dict]:
    """Recorta la foto a la trufa. Sin detección confiable devuelve la imagen completa:
    un primer plano donde la nariz llena el cuadro suele no producir caja."""
    if detector is None:
        return image, {"nose_detected": None, "nose_confidence": None, "nose_box": None}
    boxes = detector.predict(image, imgsz=320, conf=DETECTOR_MIN_CONF, device=str(device), verbose=False)[0].boxes
    if len(boxes) == 0:
        return image, {"nose_detected": False, "nose_confidence": None, "nose_box": None}
    best = int(boxes.conf.argmax())
    x1, y1, x2, y2 = boxes.xyxy[best].tolist()
    margin = CROP_MARGIN * max(x2 - x1, y2 - y1)
    crop = image.crop((max(0, round(x1 - margin)), max(0, round(y1 - margin)),
                       min(image.width, round(x2 + margin)), min(image.height, round(y2 + margin))))
    return crop, {"nose_detected": True, "nose_confidence": round(float(boxes.conf[best]), 3),
                  "nose_box": [round(v) for v in (x1, y1, x2, y2)]}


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
        # Las fotos de celular traen la rotación en EXIF; sin aplicarla la trufa llega girada.
        image = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=422, detail="El archivo no es una imagen válida")
    nose, detection = crop_nose(image)
    with torch.no_grad():
        vector = F.normalize(model(preprocess(nose).unsqueeze(0).to(device)), dim=1)[0]
    return {
        "embedding": vector.cpu().tolist(),
        "model_version": info["model_version"],
        "threshold": info["threshold"],
        "trained": info["trained"],
        **detection,
    }
