import { matchesRegion } from "../../core/bulletins";
import type { StatisticsData, StatisticsObservation, StatisticsQuery } from "../../core/plot-definition";
import { countPerDay, localDayTimestamp, mergeSeries, sumPerDay } from "../../core/time-series";

/** Weight of one avalanche per size class (EAWS avalanche activity index). */
export const AAI_WEIGHTS: Readonly<Record<number, number>> = { 1: 0.01, 2: 0.1, 3: 1, 4: 10, 5: 100 };

export const TRIGGER_TYPES = ["spontaneous", "artificial", "unknown"] as const;

export interface AvalancheActivityIndexData {
  timestamps: number[];
  index: (number | null)[];
  /** Avalanches per trigger type (stacked, sums up to all avalanches of the day). */
  triggers: Record<(typeof TRIGGER_TYPES)[number], (number | null)[]>;
}

export function avalanches(data: StatisticsData, query: StatisticsQuery): StatisticsObservation[] {
  return data.observations.filter(
    (observation) =>
      observation.type === "Avalanche" &&
      (query.microRegions.length === 0 || matchesRegion(observation.region ?? "", query.microRegions)),
  );
}

export function computeAvalancheActivityIndex(
  data: StatisticsData,
  query: StatisticsQuery,
): AvalancheActivityIndexData {
  const all = avalanches(data, query);
  const sized = all.filter((avalanche) => avalanche.avalancheSize !== null);
  const eventDate = (observation: StatisticsObservation) => localDayTimestamp(observation.eventDate);
  const { timestamps, values } = mergeSeries([
    sumPerDay(sized, eventDate, (avalanche) => AAI_WEIGHTS[avalanche.avalancheSize!] ?? 0),
    ...TRIGGER_TYPES.map((trigger) =>
      countPerDay(
        all.filter((a) => a.triggerType === trigger),
        eventDate,
      ),
    ),
  ]);
  const [index, ...triggers] = values;
  return {
    timestamps,
    index,
    triggers: Object.fromEntries(
      TRIGGER_TYPES.map((trigger, i) => [trigger, triggers[i]]),
    ) as AvalancheActivityIndexData["triggers"],
  };
}
