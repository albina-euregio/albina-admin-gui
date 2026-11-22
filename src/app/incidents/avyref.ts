import { Aspect, IncidentAvalancheSize } from "../enums/enums";
import type { IncidentAttachment, IncidentReport, VictimInformation } from "./incident-report.model";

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

/** A person avyref's incident layer links burial and catch points to. */
export interface AvyrefPerson {
  personId: string;
  /** Shown instead of the id. */
  label?: string;
}

/** The report's victims as avyref persons, so its incident layer refers to their records. */
export function avyrefPersons(victims: VictimInformation[] | null | undefined): AvyrefPerson[] {
  return (victims ?? [])
    .filter((v) => !!v?.id)
    .map((v) => ({ personId: v.id, label: v.anonymousVictimIdentifier?.trim() || undefined }));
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
      persons?: AvyrefPerson[];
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

export type AvyrefAvalancheType = "PRIMARY" | "SECONDARY" | "TERTIARY";

/** One avalanche in the avyref result of an attachment. */
export interface AvyrefAvalanche {
  attachment: IncidentAttachment;
  avalancheId: string;
  type: AvyrefAvalancheType;
  /** The name of the avyref result, which covers all its avalanches. */
  name?: string;
}

/** Every avalanche in the avyref results of the attachments, in attachment order. */
export function avyrefAvalanches(attachments: IncidentAttachment[] | null | undefined): AvyrefAvalanche[] {
  return (attachments ?? []).flatMap((attachment) => {
    const fc = getAvyref(attachment);
    return (fc?.avyref.avalanches ?? []).map(({ avalancheId, type }) => ({
      attachment,
      avalancheId,
      type,
      name: fc?.avyref.name || undefined,
    }));
  });
}

/** What avyref gives the report's geodata, in the admin GUI's formats. */
export interface AvyrefGeodata {
  /** The crown, as `"lat, lng"` lines. */
  line?: string;
  /** The outer ring of the whole avalanche, as `"lat, lng"` lines without the closing vertex. */
  polygon?: string;
  /** The point halfway along the crown. */
  midpoint?: { lat: number; lng: number };
  /** Avalanche fields from avyref's terrain metrics. */
  fields: AvyrefAvalancheFields;
}

/** The avalanche fields avyref measures in the terrain. */
export type AvyrefAvalancheFields = Partial<
  Pick<
    IncidentReport,
    | "startZoneAspect"
    | "startZoneElevation"
    | "depositElevation"
    | "slabWidth"
    | "depositWidth"
    | "startZoneAspectAccuracy"
    | "startZoneElevationAccuracy"
    | "locationAccuracy"
    | "startZoneIncline"
    | "avalancheLength"
    | "avalancheSize"
  >
>;

type Position = [lng: number, lat: number, ...rest: number[]];

/** The geodata of one avalanche of an avyref result. Fields avyref has nothing for are left out. */
export function avyrefToGeodata(fc: AvyrefCollection, avalancheId: string): AvyrefGeodata {
  const features = fc.features.filter(
    (f) => f.properties?.layer === "avalanche" && f.properties.avalancheId === avalancheId,
  );
  const geodata: AvyrefGeodata = { fields: avalancheFields(features) };

  const crown = features.find((f) => f.properties.type === "crown" && f.geometry?.type === "LineString");
  const line = positions(crown?.geometry?.coordinates);
  if (line.length >= 2) {
    geodata.line = toCoordinatesText(line);
    const [lng, lat] = alongLine(line, 0.5);
    geodata.midpoint = { lat: round(lat), lng: round(lng) };
  }

  const area = features.find((f) => f.properties.type === "avalanche" && f.geometry?.type === "Polygon");
  const ring = positions((area?.geometry?.coordinates as unknown[] | undefined)?.[0]);
  if (ring.length >= 2 && samePosition(ring[0], ring[ring.length - 1])) ring.pop();
  if (ring.length >= 3) geodata.polygon = toCoordinatesText(ring);

  return geodata;
}

/**
 * The avalanche fields from the metric properties of the avalanche's features: the start zone's aspect
 * and incline from the release area (or the whole avalanche without one), the elevation range and the
 * size from the whole avalanche, the widths along the contour (orographic width) of the release and
 * deposit areas, and the length of the main avalanche path.
 */
function avalancheFields(features: AvyrefFeature[]): AvyrefAvalancheFields {
  const part = (type: string, geometry: string) =>
    features.find((f) => f.properties.type === type && f.geometry?.type === geometry)?.properties;
  const whole = part("avalanche", "Polygon");
  const release = part("release", "Polygon");
  const deposit = part("deposit", "Polygon");
  const mainPath = part("mainPath", "LineString");
  const fields: AvyrefAvalancheFields = {};
  const aspect = toAspect(number(release?.["aspect"]) ?? number(whole?.["aspect"]));
  if (aspect) fields.startZoneAspect = aspect;
  const top = number(whole?.["maxAltitude"]) ?? number(release?.["maxAltitude"]);
  if (top !== undefined) fields.startZoneElevation = Math.round(top);
  const incline = number(release?.["slopeMean"]) ?? number(whole?.["slopeMean"]);
  if (incline !== undefined) fields.startZoneIncline = Math.round(incline);
  const bottom = number(whole?.["minAltitude"]) ?? number(deposit?.["minAltitude"]);
  if (bottom !== undefined) fields.depositElevation = Math.round(bottom);
  const slabWidth = positive(release?.["contourWidth"]);
  if (slabWidth !== undefined) fields.slabWidth = Math.round(slabWidth);
  const depositWidth = positive(deposit?.["contourWidth"]);
  if (depositWidth !== undefined) fields.depositWidth = Math.round(depositWidth);
  const length = positive(mainPath?.["length"]);
  if (length !== undefined) fields.avalancheLength = Math.round(length);
  const size = toAvalancheSize(number(whole?.["eawsSize"]));
  if (size) fields.avalancheSize = size;
  return fields;
}

function number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function positive(value: unknown): number | undefined {
  const n = number(value);
  return n !== undefined && n > 0 ? n : undefined;
}

/** EAWS sizes 1 to 5 in half steps; avyref's estimate is rounded to the nearest one. */
const SIZES = [
  IncidentAvalancheSize.small,
  IncidentAvalancheSize.small_medium,
  IncidentAvalancheSize.medium,
  IncidentAvalancheSize.medium_large,
  IncidentAvalancheSize.large,
  IncidentAvalancheSize.large_very_large,
  IncidentAvalancheSize.very_large,
  IncidentAvalancheSize.very_large_extreme,
  IncidentAvalancheSize.extreme,
];

function toAvalancheSize(size: number | undefined): IncidentAvalancheSize | undefined {
  if (size === undefined) return undefined;
  const step = Math.round(size * 2) / 2;
  return SIZES[Math.min(SIZES.length - 1, Math.max(0, (step - 1) * 2))];
}

const ASPECTS = [Aspect.N, Aspect.NE, Aspect.E, Aspect.SE, Aspect.S, Aspect.SW, Aspect.W, Aspect.NW];

/** The compass sector of an aspect in degrees clockwise from north. */
function toAspect(degrees: number | undefined): Aspect | undefined {
  if (degrees === undefined) return undefined;
  return ASPECTS[((Math.round(degrees / 45) % 8) + 8) % 8];
}

function positions(value: unknown): Position[] {
  if (!Array.isArray(value)) return [];
  return value.filter((p): p is Position => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

const round = (value: number) => Number(value.toFixed(6));

/** The text format of the report's coordinate fields, as written by a map click. */
function toCoordinatesText(points: Position[]): string {
  return points.map(([lng, lat]) => `${lat.toFixed(6)}, ${lng.toFixed(6)}`).join("\n");
}

function samePosition(a: Position, b: Position): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Great-circle distance in metres. */
function haversine([lng1, lat1]: Position, [lng2, lat2]: Position): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The point at `fraction` of the line's length, interpolated on the segment it falls on. Segments are
 * short enough for linear interpolation of lat/lng.
 */
function alongLine(line: Position[], fraction: number): Position {
  const lengths = line.slice(1).map((p, i) => haversine(line[i], p));
  let remaining = fraction * lengths.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] && lengths[i] > 0) {
      const t = remaining / lengths[i];
      const [lng1, lat1] = line[i];
      const [lng2, lat2] = line[i + 1];
      return [lng1 + t * (lng2 - lng1), lat1 + t * (lat2 - lat1)];
    }
    remaining -= lengths[i];
  }
  return line[line.length - 1];
}

/** What a single property of the report would become when filled from avyref. */
export interface AvyrefChange {
  /** The report field, or `point` for latitude and longitude together. */
  key: keyof AvyrefAvalancheFields | "lineCoordinatesText" | "polygonCoordinatesText" | "point";
  /** The report's value now, undefined if it is empty. */
  current?: unknown;
  /** The value from avyref. */
  next: unknown;
  /** The report fields to set when the change is applied. */
  patch: Partial<IncidentReport>;
}

/**
 * The properties of the report that filling it with `geodata` would change, in the order of the form.
 * Properties avyref has nothing for, or that already hold avyref's value, are left out. A change with
 * a `current` value overwrites existing data.
 */
export function avyrefChanges(report: IncidentReport, geodata: AvyrefGeodata): AvyrefChange[] {
  const changes: AvyrefChange[] = [];
  const isEmpty = (value: unknown) => value == null || (typeof value === "string" && !value.trim());
  const add = (key: AvyrefChange["key"], current: unknown, next: unknown, patch: Partial<IncidentReport>) => {
    if (isEmpty(next)) return;
    const value = typeof current === "string" ? current.trim() : current;
    if (value === next) return;
    changes.push({ key, current: isEmpty(value) ? undefined : value, next, patch });
  };

  const point = geodata.midpoint;
  if (point) {
    const current =
      report.latitude != null && report.longitude != null ? { lat: report.latitude, lng: report.longitude } : undefined;
    if (current?.lat !== point.lat || current?.lng !== point.lng) {
      changes.push({ key: "point", current, next: point, patch: { latitude: point.lat, longitude: point.lng } });
    }
  }
  add("lineCoordinatesText", report.lineCoordinatesText, geodata.line, { lineCoordinatesText: geodata.line });
  add("polygonCoordinatesText", report.polygonCoordinatesText, geodata.polygon, {
    polygonCoordinatesText: geodata.polygon,
  });
  for (const key of Object.keys(geodata.fields) as (keyof AvyrefAvalancheFields)[]) {
    add(key, report[key], geodata.fields[key], { [key]: geodata.fields[key] });
  }
  return changes;
}

/**
 * Where a report field's value came from when it was filled from avyref. Kept per field in the report's
 * `customData.avyrefFilled`, together with the value it was filled with, so a later manual edit of the
 * field can be told apart from avyref's value.
 */
export interface AvyrefFillSource {
  /** The attachment whose avyref result the value came from; missing while it isn't uploaded yet. */
  attachmentId?: string;
  /** The attachment's file name at the time of filling, shown if the attachment can't be found anymore. */
  fileName?: string;
  avalancheId: string;
  avalancheType: AvyrefAvalancheType;
  avalancheName?: string;
  /** When the field was filled, as an ISO timestamp. */
  filledAt: string;
  /** The value the field was filled with. */
  value: unknown;
}

export type AvyrefFilledFields = Partial<Record<keyof IncidentReport, AvyrefFillSource>>;

/** The avyref fill sources stored on the report, by field. */
export function getAvyrefFilled(report: IncidentReport): AvyrefFilledFields {
  const value = report?.customData?.["avyrefFilled"];
  return value && typeof value === "object" ? (value as AvyrefFilledFields) : {};
}

/**
 * A copy of the report with `patch` applied and every patched field recorded as filled from `avalanche` at
 * `filledAt`, keeping other custom data and the sources of the fields not patched.
 */
export function withAvyrefFilled(
  report: IncidentReport,
  patch: Partial<IncidentReport>,
  avalanche: AvyrefAvalanche,
  filledAt: Date,
): IncidentReport {
  const source: Omit<AvyrefFillSource, "value"> = {
    attachmentId: avalanche.attachment.id ?? undefined,
    fileName: avalanche.attachment.fileName ?? undefined,
    avalancheId: avalanche.avalancheId,
    avalancheType: avalanche.type,
    avalancheName: avalanche.name,
    filledAt: filledAt.toISOString(),
  };
  const filled: AvyrefFilledFields = { ...getAvyrefFilled(report) };
  for (const [key, value] of Object.entries(patch)) {
    filled[key as keyof IncidentReport] = { ...source, value };
  }
  return { ...report, ...patch, customData: { ...report.customData, avyrefFilled: filled } };
}

/** The fields of the report that still hold the value they were filled with from avyref, with its source. */
export function avyrefFilledFields(report: IncidentReport): AvyrefFilledFields {
  return Object.fromEntries(
    Object.entries(getAvyrefFilled(report)).filter(
      ([key, source]) => source && report[key as keyof IncidentReport] === source.value,
    ),
  );
}
