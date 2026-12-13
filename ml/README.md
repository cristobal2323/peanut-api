# TrufaNet

Modelo biométrico propio de Trufa ID: convierte la foto de una trufa (nariz) en un
embedding de 512 dimensiones. Dos fotos del mismo perro deben quedar cerca (similitud
coseno alta) y las de perros distintos, lejos.

- **Arquitectura:** ResNet18 preentrenado + proyección a 512-d, entrenado con ArcFace.
- **Hardware:** Apple Silicon vía PyTorch MPS (`device: auto`); también CUDA o CPU.
- **Evaluación:** siempre sobre perros que el modelo no vio al entrenar (rank-1, EER, TAR@FAR 1%).

## Preparar

```bash
cd ml
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Datos

Una carpeta por perro, con al menos 2 fotos de su trufa (recortadas a la nariz):

```
data/noses/
├── <id_perro_1>/  foto1.jpg  foto2.jpg ...
└── <id_perro_2>/  ...
```

Fases sugeridas: 50 perros / 1.000 fotos → 500 / 10.000 → 2.000 / 40.000.

## Entrenar

```bash
.venv/bin/python train.py --config configs/trufanet_r18.yaml
```

Guarda el mejor modelo (menor EER en perros no vistos) en `weights/trufanet.pt`, junto
con su versión y el umbral de decisión. Los experimentos quedan en MLflow:

```bash
.venv/bin/mlflow ui --backend-store-uri sqlite:///mlflow.db
```

Para probar el pipeline sin datos reales:

```bash
.venv/bin/python scripts/make_synthetic.py --out data/synthetic
.venv/bin/python train.py --data-dir data/synthetic --epochs 4 --output weights/smoke.pt
```

## Servir

```bash
.venv/bin/uvicorn serve:app --host 127.0.0.1 --port 8000
```

- `GET /health` — versión del modelo, umbral y si está entrenado.
- `POST /embed` — multipart `file` → `{ embedding, model_version, threshold, trained, nose_detected,
  nose_confidence, nose_box }`.

Variables: `TRUFANET_WEIGHTS` (ruta del modelo), `TRUFANET_API_KEY` (opcional, header
`x-api-key`), `TRUFANET_DEVICE`, `TRUFANET_DETECTOR` (ruta del detector de nariz, por defecto
`weights/yolo/nose-v1/weights/best.pt`), `TRUFANET_DETECTOR_MIN_CONF` (por defecto 0.4).

Si el archivo del detector existe, `/embed` recorta la foto a la trufa antes de calcular el
embedding y `model_version` lleva el sufijo del detector (p. ej. `...+nose-v1`), porque el recorte
cambia los embeddings: activar o cambiar el detector obliga a re-embeber. Sin detector,
`nose_detected` es `null`. Con detector y sin caja (`nose_detected: false`) se usa la foto
completa: es correcto en un primer plano donde la trufa llena el cuadro, pero en una foto de lejos
el embedding no sirve, así que conviene pedir otra toma.

Sin `weights/trufanet.pt` el servicio usa una **línea base** (ResNet18 de ImageNet): permite
probar el flujo, pero no distingue perros. En ese modo el backend nunca declara una
coincidencia, solo lista candidatos.

Al cambiar de modelo cambia `model_version`, y el backend solo compara huellas de la misma
versión: hay que volver a registrar las trufas (re-embeber las fotos guardadas).

## Detector de nariz

YOLOv8n de una clase (`nose`) para ubicar y recortar la trufa antes del embedding. Se entrena en
dos pasos: primero solo con caras anotadas a mano, y luego ese modelo etiqueta fotos de perros de
mayor resolución, de las que se generan recortes con zoom para cubrir los primeros planos.

```bash
# 1. Detector inicial con caras anotadas (data/nose-detector.yaml apunta al set de Kaggle)
.venv/bin/yolo detect train model=weights/yolov8n.pt data=data/nose-detector.yaml imgsz=320 \
  epochs=60 batch=64 device=mps project=$PWD/weights/yolo name=nose-v0

# 2. Armar el set ampliado con pseudo-etiquetas y zoom, y reentrenar
.venv/bin/python scripts/build_nose_detector_set.py --teacher weights/yolo/nose-v0/weights/best.pt
.venv/bin/yolo detect train model=weights/yolov8n.pt data=data/nose-detector-v1.yaml imgsz=320 \
  epochs=30 batch=64 device=mps project=$PWD/weights/yolo name=nose-v1
```

El mejor modelo queda en `weights/yolo/nose-v1/weights/best.pt`. Si la trufa ocupa casi toda la
foto el detector puede no devolver caja: en ese caso se usa la imagen completa.

Ultralytics tiene licencia AGPL-3.0; su uso en un servicio cerrado requiere licencia comercial.

## Pendiente

- Usar `nose_detected` en el backend/app para pedir otra foto cuando no se ve la trufa.
- Control de calidad de la captura (enfoque, encuadre).
