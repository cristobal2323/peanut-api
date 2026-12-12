import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { t } from '../i18n/messages';

export type NoseEmbeddingResult = {
  embedding: number[];
  modelVersion: string;
  threshold: number;
  trained: boolean;
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const EMBEDDING_SIZE = 512;

/** Cliente HTTP del servicio de inferencia TrufaNet (ml/serve.py). */
@Injectable()
export class TrufaNetClient {
  private readonly logger = new Logger(TrufaNetClient.name);
  private readonly baseUrl = (process.env.TRUFANET_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

  /** Hosts desde los que se aceptan imágenes; por defecto solo Supabase Storage. */
  private isAllowedHost(hostname: string) {
    const configured = (process.env.IMAGE_ALLOWED_HOSTS || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (configured.length > 0) {
      return configured.includes(hostname.toLowerCase());
    }
    return hostname.toLowerCase().endsWith('.supabase.co');
  }

  private async downloadImage(imageUrl: string, lang?: string): Promise<Blob> {
    const invalid = new HttpException(t(lang, 'INVALID_SCAN_IMAGE'), HttpStatus.BAD_REQUEST);
    let url: URL;
    try {
      url = new URL(imageUrl);
    } catch {
      throw invalid;
    }
    if (!['http:', 'https:'].includes(url.protocol) || !this.isAllowedHost(url.hostname)) {
      throw invalid;
    }

    let res: Response;
    try {
      res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
    } catch {
      throw invalid;
    }
    if (!res.ok) {
      throw invalid;
    }
    const blob = await res.blob();
    if (blob.size === 0 || blob.size > MAX_IMAGE_BYTES) {
      throw invalid;
    }
    return blob;
  }

  /** Versión del modelo que está sirviendo TrufaNet ahora mismo. */
  async currentModelVersion(): Promise<string> {
    const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      throw new Error(`TrufaNet respondió ${res.status} en /health`);
    }
    const data = (await res.json()) as { model_version?: string };
    if (!data.model_version) {
      throw new Error('TrufaNet no informó la versión del modelo');
    }
    return data.model_version;
  }

  async embedFromUrl(imageUrl: string, lang?: string): Promise<NoseEmbeddingResult> {
    const image = await this.downloadImage(imageUrl, lang);
    const form = new FormData();
    form.append('file', image, 'nose.jpg');

    const headers: Record<string, string> = {};
    if (process.env.TRUFANET_API_KEY) {
      headers['x-api-key'] = process.env.TRUFANET_API_KEY;
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/embed`, {
        method: 'POST',
        body: form,
        headers,
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      this.logger.error(`TrufaNet no responde en ${this.baseUrl}: ${(error as Error).message}`);
      throw new HttpException(t(lang, 'BIOMETRICS_UNAVAILABLE'), HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (res.status === 413 || res.status === 422) {
      throw new HttpException(t(lang, 'INVALID_SCAN_IMAGE'), HttpStatus.BAD_REQUEST);
    }
    if (!res.ok) {
      this.logger.error(`TrufaNet respondió ${res.status}`);
      throw new HttpException(t(lang, 'BIOMETRICS_UNAVAILABLE'), HttpStatus.SERVICE_UNAVAILABLE);
    }

    const data = (await res.json()) as {
      embedding: number[];
      model_version: string;
      threshold: number;
      trained: boolean;
    };
    if (
      !Array.isArray(data.embedding) ||
      data.embedding.length !== EMBEDDING_SIZE ||
      !data.embedding.every((v) => Number.isFinite(v))
    ) {
      this.logger.error('TrufaNet devolvió un embedding inválido');
      throw new HttpException(t(lang, 'BIOMETRICS_UNAVAILABLE'), HttpStatus.SERVICE_UNAVAILABLE);
    }

    const override = Number(process.env.TRUFANET_MATCH_THRESHOLD);
    return {
      embedding: data.embedding,
      modelVersion: data.model_version,
      threshold: Number.isFinite(override) && override > 0 ? override : data.threshold,
      trained: data.trained,
    };
  }
}
