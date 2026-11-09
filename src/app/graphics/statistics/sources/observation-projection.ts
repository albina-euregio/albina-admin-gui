import type { StatisticsObservation } from "../core/plot-definition";

// Source specific raw data is untyped; optional chaining over `any` keeps the lookups readable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

/**
 * "Basic" projection of a generic observation: only the fields the statistics need. Applied while
 * streaming the API response, so the full observations (with texts, images, raw `$data`) are never kept.
 *
 * Source specific fields (Lawis, LoLaKronos, Snobs, LwdKip) are looked up in `$data` first, then on
 * the observation itself – ported from LINEA `aws-stats/datastore.ts`.
 */
export function toStatisticsObservation(observation: AnyRecord): StatisticsObservation | null {
  const eventDate = new Date(observation["eventDate"]).getTime();
  if (Number.isNaN(eventDate)) return null;
  const data: AnyRecord = { ...observation, ...(isRecord(observation["$data"]) ? observation["$data"] : {}) };
  return {
    type: observation["$type"],
    eventDate,
    region: observation["region"] || undefined,
    avalancheSize: extractAvalancheSize(data),
    triggerType: extractTriggerType(data),
  };
}

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function extraDialogRow(properties: AnyRecord, match: (label: string) => boolean): AnyRecord | undefined {
  const rows = properties["$extraDialogRows"];
  return Array.isArray(rows) ? rows.find((row) => typeof row?.label === "string" && match(row.label)) : undefined;
}

export function extractAvalancheSize(properties: AnyRecord): number | null {
  const candidates = [
    properties["avalanche"]?.size?.id,
    extraDialogRow(properties, (label) => label === "observations.avalancheSize")?.["value"],
    properties["avalancheSize"],
  ];
  for (const candidate of candidates) {
    const size = toNumber(candidate);
    if (size !== undefined && size >= 1 && size <= 5) return Math.round(size);
  }

  const text = String(properties["avalancheSize"] ?? properties["LAWINENGROESSE"] ?? "").toLowerCase();
  if (text.includes("very") || text.includes("sehr")) return 4;
  if (text.includes("small") || text.includes("klein")) return 1;
  if (text.includes("medium") || text.includes("mittel")) return 2;
  if (text.includes("large") || text === "gross") return 3;
  return null;
}

function convertTriggerType(text: string): StatisticsObservation["triggerType"] {
  switch (text.toLowerCase()) {
    case "artificial":
    case "remote":
    case "lowadditionalload":
    case "highadditionalload":
    case "blast":
    case "triggered":
      return "artificial";
    case "spontaneous":
    case "natural":
      return "spontaneous";
    default:
      return "unknown";
  }
}

export function extractTriggerType(properties: AnyRecord): StatisticsObservation["triggerType"] {
  const release = properties["avalanche"]?.release?.text ?? properties["avalancheRelease"];
  if (release) return convertTriggerType(String(release));

  // LwdKip: SPRENGUNG 0 = spontaneous, 1 = blasting
  if (properties["SPRENGUNG"] !== undefined && properties["SPRENGUNG"] !== null) {
    return properties["SPRENGUNG"] ? "artificial" : "spontaneous";
  }

  const row = extraDialogRow(
    properties,
    (label) => label.includes("release") || label.includes("Sprengung") || label.includes("trigger"),
  );
  if (row?.["value"] !== undefined && row["value"] !== null) return convertTriggerType(String(row["value"]));
  if (row?.["boolean"] !== undefined) return row["boolean"] ? "artificial" : "spontaneous";
  return "unknown";
}
