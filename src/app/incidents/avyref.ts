import type { IncidentAttachment } from "./incident-report.model";

/**
 * Integration of avyref, which georeferences an avalanche from a photo (monoplotting). The hosted
 * app (`environment.avyrefUrl`) runs in an iframe and talks to the admin GUI over `postMessage`; its result, a
 * GeoJSON FeatureCollection with an `avyref` header, is kept in the attachment's `customData.avyref`.
 * Giving it back to avyref continues the editing from its `avyref.session`.
 */

/** The part of avyref's export the admin GUI reads; the rest is kept as it is. */
export interface AvyrefCollection {
  type: "FeatureCollection";
  features: AvyrefFeature[];
  avyref: {
    schemaVersion: number;
    avalanches?: { avalancheId: string; type: "PRIMARY" | "SECONDARY" | "TERTIARY" }[];
    name?: string;
    [key: string]: unknown;
  };
}

export interface AvyrefFeature {
  type: "Feature";
  id?: string;
  /** `[lng, lat, alt]` positions in WGS84. */
  geometry: { type: string; coordinates: unknown } | null;
  properties: {
    layer?: "avalanche" | "incident";
    type?: string;
    avalancheId?: string;
    [key: string]: unknown;
  };
}

/** Messages from the admin GUI to avyref. */
export type AvyrefHostMessage =
  | {
      type: "avyref:open";
      photo: Blob;
      fileName?: string;
      geojson?: AvyrefCollection;
      editor?: { name: string; email: string; organization: string };
      locale?: "de" | "en";
      incident?: boolean;
      fallbackPosition?: { lat: number; lng: number };
    }
  | { type: "avyref:export" };

/** Messages from avyref to the admin GUI. */
export type AvyrefMessage =
  | { type: "avyref:ready" }
  | { type: "avyref:opened"; error?: string }
  | { type: "avyref:change" }
  | { type: "avyref:result"; geojson?: AvyrefCollection; error?: string };

/** Whether avyref can work with the attachment: any image, uploaded or still staged. */
export function isAvyrefPhoto(attachment: IncidentAttachment): boolean {
  return (!!attachment?.id || !!attachment?.file) && !!attachment.mediaType?.startsWith("image/");
}

/** The avyref result stored on the attachment, if any. */
export function getAvyref(attachment: IncidentAttachment): AvyrefCollection | undefined {
  const value = attachment?.customData?.["avyref"] as AvyrefCollection | undefined;
  return value?.type === "FeatureCollection" && Array.isArray(value.features) && value.avyref ? value : undefined;
}

/** A copy of the attachment that holds `geojson` as its avyref result, keeping other custom data. */
export function withAvyref(attachment: IncidentAttachment, geojson: AvyrefCollection): IncidentAttachment {
  return { ...attachment, customData: { ...attachment.customData, avyref: geojson } };
}

/** The iframe URL of avyref in embed mode, or undefined if avyref isn't configured. */
export function avyrefEmbedUrl(avyrefUrl: string | undefined): URL | undefined {
  if (!avyrefUrl) return undefined;
  try {
    const url = new URL(avyrefUrl);
    url.searchParams.set("embed", "");
    return url;
  } catch {
    return undefined;
  }
}
