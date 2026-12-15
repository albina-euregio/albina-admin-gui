import {
  type DangerSourceVariantModel,
  DangerSourceVariantStatus,
  DangerSourceVariantType,
} from "app/danger-sources/models/danger-source-variant.model";

import { dayTimestamp } from "./time-series";

export interface VariantSeries {
  /** Title of the danger source the variants belong to. */
  name: string;
  /** Aligned with {@link VariantSeriesData.timestamps}; `null` where the source had no variant. */
  values: (number | null)[];
}

export interface VariantSeriesData {
  microRegion: string | null;
  timestamps: number[];
  series: VariantSeries[];
}

/** Analysis variants that are active or dormant, as used by the LINEA plots. */
export function relevantVariants(
  variants: readonly DangerSourceVariantModel[],
  microRegion: string,
): DangerSourceVariantModel[] {
  return variants.filter(
    (variant) =>
      variant.dangerSourceVariantType === DangerSourceVariantType.analysis &&
      (variant.dangerSourceVariantStatus === DangerSourceVariantStatus.active ||
        variant.dangerSourceVariantStatus === DangerSourceVariantStatus.dormant) &&
      (variant.regions ?? []).includes(microRegion),
  );
}

/**
 * Groups the relevant variants of a micro-region by day and danger source and extracts one value each.
 * If a danger source has several variants on a day (e.g. for different aspects), the highest value is taken.
 */
export function variantSeriesPerDay(
  variants: readonly DangerSourceVariantModel[],
  microRegion: string | undefined,
  value: (variant: DangerSourceVariantModel) => number | null | undefined,
): VariantSeriesData {
  if (!microRegion) return { microRegion: null, timestamps: [], series: [] };
  const perDay = new Map<number, Map<string, number | null>>();
  for (const variant of relevantVariants(variants, microRegion)) {
    const day = dayTimestamp(variant.validUntil);
    if (day === null) continue;
    const byName = perDay.get(day) ?? new Map<string, number | null>();
    const name = variant.dangerSource?.title || "–";
    const current = byName.get(name) ?? null;
    const next = value(variant) ?? null;
    byName.set(name, current === null ? next : next === null ? current : Math.max(current, next));
    perDay.set(day, byName);
  }
  const timestamps = [...perDay.keys()].sort((a, b) => a - b);
  const names = [...new Set([...perDay.values()].flatMap((byName) => [...byName.keys()]))].sort();
  return {
    microRegion,
    timestamps,
    series: names.map((name) => ({ name, values: timestamps.map((t) => perDay.get(t)!.get(name) ?? null) })),
  };
}
