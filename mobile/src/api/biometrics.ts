import { http } from "./http";
import { DogApi, mapApiDogToDog } from "./dogs";
import { MatchResult } from "../types";
import { colors } from "../theme";

type ScanCandidateApi = {
  id: string;
  score: number;
  rank: number;
  candidateDog: DogApi & {
    owner?: { id: string; name: string; phone?: string | null } | null;
  };
};

export type ScanEventApi = {
  id: string;
  mode: "NOSE" | "APPEARANCE";
  status: "PENDING" | "MATCHED" | "NO_MATCH";
  dogId?: string | null;
  matchScore?: number | null;
  createdAt: string;
  image: { id: string; url: string };
  location?: { latitude: number; longitude: number; addressText?: string | null } | null;
  results: ScanCandidateApi[];
  modelVersion?: string | null;
  threshold?: number | null;
  modelTrained?: boolean | null;
};

export type NosePrintApi = {
  id: string;
  dogId: string;
  imageUrl: string;
  modelVersion: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Los ids reales de escaneo son UUID; los de datos de demostración no. */
export const isScanEventId = (id: string) => UUID_RE.test(id);

const toConfidence = (score: number) => Math.max(0, Math.min(100, Math.round(score * 100)));

export function mapScanToMatch(scan: ScanEventApi, locale: "es" | "en" = "es"): MatchResult | undefined {
  const best = scan.results[0];
  if (scan.status !== "MATCHED" || !best) return undefined;
  const confidence = toConfidence(best.score);
  const owner = best.candidateDog.owner;
  return {
    id: scan.id,
    confidence,
    registeredDog: mapApiDogToDog(best.candidateDog, locale),
    foundReport: {
      id: scan.id,
      photo: scan.image.url,
      noseScanned: true,
      location: {
        latitude: scan.location?.latitude ?? 0,
        longitude: scan.location?.longitude ?? 0,
        address: scan.location?.addressText ?? undefined,
      },
      createdAt: scan.createdAt,
    },
    breakdown: [
      { label: locale === "en" ? "Nose print" : "Huella de trufa", value: confidence, color: colors.primary },
    ],
    owner: owner ? { name: owner.name, phone: owner.phone ?? undefined } : undefined,
  };
}

export const biometricsApi = {
  /** Registra una huella de trufa para un perro propio. */
  enrollNosePrint: (dogId: string, imageUrl: string) =>
    http<NosePrintApi>(`/dogs/${dogId}/nose-prints`, {
      method: "POST",
      body: JSON.stringify({ imageUrl }),
    }),

  /** Identifica un perro a partir de la foto de su trufa. */
  scanNose: (imageUrl: string, coords?: { latitude: number; longitude: number }) =>
    http<ScanEventApi>("/scan-events", {
      method: "POST",
      body: JSON.stringify({ imageUrl, mode: "NOSE", ...coords }),
    }),

  getScan: (id: string) => http<ScanEventApi>(`/scan-events/${id}`),
};
