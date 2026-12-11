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
- `POST /embed` — multipart `file` → `{ embedding, model_version, threshold, trained }`.

Variables: `TRUFANET_WEIGHTS` (ruta del modelo), `TRUFANET_API_KEY` (opcional, header
`x-api-key`), `TRUFANET_DEVICE`.

Sin `weights/trufanet.pt` el servicio usa una **línea base** (ResNet18 de ImageNet): permite
probar el flujo, pero no distingue perros. En ese modo el backend nunca declara una
coincidencia, solo lista candidatos.

Al cambiar de modelo cambia `model_version`, y el backend solo compara huellas de la misma
versión: hay que volver a registrar las trufas (re-embeber las fotos guardadas).

## Pendiente

- Detector de trufa (YOLO) para recortar la nariz automáticamente antes del embedding.
- Control de calidad de la captura (enfoque, encuadre).
