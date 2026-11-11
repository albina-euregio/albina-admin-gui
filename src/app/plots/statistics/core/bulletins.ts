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
 * Per day, the share (in %) of covered micro-regions per key. A micro-region is counted once per key
 * even if multiple bulletins cover it that day. When keys overlap, their shares may sum to more than
 * 100%. Set `includeRegionsWithoutKeys` for multi-label plots whose denominator includes regions with
 * bulletins but no matching key.
 */
export function microRegionSharePerDay<K extends string | number>(
  bulletins: readonly Bulletin[],
  regionCodes: readonly string[],
  allKeys: readonly K[],
  keys: (bulletin: Bulletin) => readonly K[],
  options: { includeRegionsWithoutKeys?: boolean } = {},
): { timestamps: number[]; shares: Record<K, number[]> } {
  const keySet = new Set(allKeys);
  const perDay = new Map<number, { regions: Set<string>; regionsByKey: Map<K, Set<string>> }>();
  for (const bulletin of bulletins) {
    const day = bulletinDay(bulletin);
    if (day === null) continue;
    const regions = new Set(
      (bulletin.regions ?? [])
        .map((region) => region.regionID)
        .filter((regionId) => matchesRegion(regionId, regionCodes)),
    );
    if (regions.size === 0) continue;

    const bulletinKeys = new Set(keys(bulletin).filter((key) => keySet.has(key)));
    if (bulletinKeys.size === 0 && !options.includeRegionsWithoutKeys) continue;

    const dayData = perDay.get(day) ?? { regions: new Set<string>(), regionsByKey: new Map<K, Set<string>>() };
    for (const region of regions) dayData.regions.add(region);
    for (const key of bulletinKeys) {
      const keyRegions = dayData.regionsByKey.get(key) ?? new Set<string>();
      for (const region of regions) keyRegions.add(region);
      dayData.regionsByKey.set(key, keyRegions);
    }
    perDay.set(day, dayData);
  }
  const timestamps = [...perDay.keys()].sort((a, b) => a - b);
  const shares = Object.fromEntries(allKeys.map((key) => [key, [] as number[]])) as Record<K, number[]>;
  for (const day of timestamps) {
    const dayData = perDay.get(day)!;
    const denominator = options.includeRegionsWithoutKeys
      ? dayData.regions.size
      : new Set([...dayData.regionsByKey.values()].flatMap((regions) => [...regions])).size;
    for (const key of allKeys) {
      shares[key].push(denominator ? ((dayData.regionsByKey.get(key)?.size ?? 0) / denominator) * 100 : 0);
    }
  }
  return { timestamps, shares };
}
