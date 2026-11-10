import { bulletinsInRegions } from "../../core/bulletins";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";
import { type DailySeries, dayTimestamp, mergeSeries } from "../../core/time-series";
import { highestDangerLevelPerDay } from "../danger-rating/danger-rating.data";

export interface StressLevelData {
  timestamps: number[];
  dangerLevel: (number | null)[];
  /** One anonymous series per forecaster. */
  stress: (number | null)[][];
}

export function computeStressLevel(data: StatisticsData, query: StatisticsQuery): StressLevelData {
  const perPerson: DailySeries[] = Object.values(data.stress).map((entries) => {
    const perDay = new Map<number, number>();
    for (const entry of entries) {
      const day = dayTimestamp(entry.date);
      if (day !== null) perDay.set(day, entry.stressLevel);
    }
    const timestamps = [...perDay.keys()].sort((a, b) => a - b);
    return { timestamps, values: timestamps.map((t) => perDay.get(t)!) };
  });
  const { timestamps, values } = mergeSeries([
    highestDangerLevelPerDay(bulletinsInRegions(data.bulletins, query.regionCodes)),
    ...perPerson,
  ]);
  const [dangerLevel, ...stress] = values;
  return { timestamps, dangerLevel, stress };
}
