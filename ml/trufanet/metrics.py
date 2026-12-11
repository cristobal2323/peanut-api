"""Métricas biométricas sobre perros no vistos en el entrenamiento."""
import numpy as np


def biometric_metrics(embeddings: np.ndarray, labels: np.ndarray) -> dict:
    """Recibe embeddings L2-normalizados (N, D) y la identidad de cada uno.

    - rank1: fracción de fotos cuyo vecino más cercano (excluyéndose) es el mismo perro.
    - eer: tasa de error igual en verificación 1:1 sobre todos los pares.
    - tar_at_far_1: aceptación de genuinos cuando solo se acepta 1% de impostores.
    - threshold: umbral de similitud coseno en el punto EER.
    """
    sims = embeddings @ embeddings.T
    n = len(labels)
    same = labels[:, None] == labels[None, :]

    masked = sims.copy()
    np.fill_diagonal(masked, -np.inf)
    rank1 = float(np.mean(labels[masked.argmax(axis=1)] == labels))

    upper = np.triu_indices(n, k=1)
    scores, genuine = sims[upper], same[upper]
    pos, neg = np.sort(scores[genuine]), np.sort(scores[~genuine])
    if len(pos) == 0 or len(neg) == 0:
        return {"rank1": rank1, "eer": float("nan"), "tar_at_far_1": float("nan"), "threshold": 0.5}

    thresholds = np.unique(scores)
    far = 1.0 - np.searchsorted(neg, thresholds, side="left") / len(neg)  # impostores aceptados
    frr = np.searchsorted(pos, thresholds, side="left") / len(pos)        # genuinos rechazados
    i = int(np.argmin(np.abs(far - frr)))
    ok = far <= 0.01
    return {
        "rank1": rank1,
        "eer": float((far[i] + frr[i]) / 2),
        "tar_at_far_1": float(1.0 - frr[ok].min()) if ok.any() else 0.0,
        "threshold": float(thresholds[i]),
    }
