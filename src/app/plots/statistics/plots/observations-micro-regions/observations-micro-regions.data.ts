import type { MicroRegionOutlines, StatisticsData, StatisticsQuery } from "../../core/plot-definition";

export interface ObservationsMicroRegionsData {
  /** Outlines of the shown micro-regions. */
  outlines: MicroRegionOutlines;
  /** Number of observations per shown micro-region, in the order of `outlines`. */
  counts: { id: string; count: number }[];
  max: number;
}

/**
 * Total number of observations per micro-region. Shows the micro-regions selected on the map,
 * or all micro-regions of the map if none is selected.
 */
export function computeObservationsMicroRegions(
  data: StatisticsData,
  query: StatisticsQuery,
): ObservationsMicroRegionsData {
  const selected = new Set(query.microRegions);
  const features = (data.microRegionOutlines?.features ?? []).filter(
    (feature) => selected.size === 0 || selected.has(feature.properties.id),
  );
  const perRegion = new Map(features.map((feature) => [feature.properties.id, 0]));
  for (const observation of data.observations) {
    const count = perRegion.get(observation.region ?? "");
    if (count !== undefined) perRegion.set(observation.region!, count + 1);
  }
  const counts = [...perRegion].map(([id, count]) => ({ id, count }));
  return {
    outlines: { type: "FeatureCollection", features },
    counts,
    max: Math.max(0, ...counts.map((region) => region.count)),
  };
}
