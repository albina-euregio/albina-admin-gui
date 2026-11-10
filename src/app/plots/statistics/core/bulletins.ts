import type { Bulletin } from "app/models/CAAMLv6";

import { dangerLevel } from "./danger-rating";
import { dayTimestamp } from "./time-series";

/** The day a bulletin is valid for (UTC midnight). */
export function bulletinDay(bulletin: Bulletin): number | null {
  return dayTimestamp(bulletin.validTime?.endTime ?? bulletin.publicationTime);
}

/** Highest danger level (1–5) of a bulletin, 0 if it has none. */
export function highestDangerLevel(bulletin: Bulletin): number {
  return Math.max(0, ...(bulletin.dangerRatings ?? []).map((rating) => dangerLevel(rating.mainValue)));
}

/** `true` if `id` belongs to one of the region prefixes; an empty list matches everything. */
export function matchesRegion(id: string, regionCodes: readonly string[]): boolean {
  return regionCodes.length === 0 || regionCodes.some((code) => id.startsWith(code));
}

/** Number of micro-regions of the bulletin inside the selected regions. */
export function matchingMicroRegionCount(bulletin: Bulletin, regionCodes: readonly string[]): number {
  return (bulletin.regions ?? []).filter((region) => matchesRegion(region.regionID, regionCodes)).length;
}

export function bulletinsInRegions(bulletins: readonly Bulletin[], regionCodes: readonly string[]): Bulletin[] {
  return bulletins.filter((bulletin) => matchingMicroRegionCount(bulletin, regionCodes) > 0);
}

export function bulletinsForMicroRegion(bulletins: readonly Bulletin[], microRegion: string): Bulletin[] {
  return bulletins.filter((bulletin) => (bulletin.regions ?? []).some((region) => region.regionID === microRegion));
}

/**
 * Per day, the share (in %) of micro-region-days per key. `keys(bulletin)` returns the keys a bulletin
 * contributes to; each key is weighted with the number of matching micro-regions of that bulletin.
 */
export function microRegionSharePerDay<K extends string | number>(
  bulletins: readonly Bulletin[],
  regionCodes: readonly string[],
  allKeys: readonly K[],
  keys: (bulletin: Bulletin) => readonly K[],
): { timestamps: number[]; shares: Record<K, number[]> } {
  const perDay = new Map<number, Map<K, number>>();
  for (const bulletin of bulletins) {
    const day = bulletinDay(bulletin);
    const weight = matchingMicroRegionCount(bulletin, regionCodes);
    const bulletinKeys = keys(bulletin);
    if (day === null || weight === 0 || bulletinKeys.length === 0) continue;
    const counts = perDay.get(day) ?? new Map<K, number>();
    for (const key of bulletinKeys) counts.set(key, (counts.get(key) ?? 0) + weight);
    perDay.set(day, counts);
  }
  const timestamps = [...perDay.keys()].sort((a, b) => a - b);
  const shares = Object.fromEntries(allKeys.map((key) => [key, [] as number[]])) as Record<K, number[]>;
  for (const day of timestamps) {
    const counts = perDay.get(day)!;
    const sum = [...counts.values()].reduce((a, b) => a + b, 0);
    for (const key of allKeys) shares[key].push(sum > 0 ? ((counts.get(key) ?? 0) / sum) * 100 : 0);
  }
  return { timestamps, shares };
}
