import { AvalancheProblem } from "app/enums/enums";

import { microRegionSharePerDay } from "../../core/bulletins";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

/** Display order (bottom to top), as in LINEA. */
export const AVALANCHE_PROBLEMS = [
  AvalancheProblem.persistent_weak_layers,
  AvalancheProblem.new_snow,
  AvalancheProblem.wind_slab,
  AvalancheProblem.wet_snow,
  AvalancheProblem.gliding_snow,
  AvalancheProblem.cornices,
  AvalancheProblem.no_distinct_avalanche_problem,
] as const;

export interface AvalancheProblemMicroRegionsData {
  timestamps: number[];
  /** Only problems that occur at least once, share (%) of micro-regions per day. */
  rows: { problem: AvalancheProblem; shares: number[] }[];
}

export function computeAvalancheProblemMicroRegions(
  data: StatisticsData,
  query: StatisticsQuery,
): AvalancheProblemMicroRegionsData {
  const { timestamps, shares } = microRegionSharePerDay(
    data.bulletins,
    query.regionCodes,
    AVALANCHE_PROBLEMS,
    (bulletin) => [
      ...new Set(
        (bulletin.avalancheProblems ?? [])
          .map((problem) => problem.problemType)
          .filter((type): type is (typeof AVALANCHE_PROBLEMS)[number] =>
            (AVALANCHE_PROBLEMS as readonly string[]).includes(type ?? ""),
          ),
      ),
    ],
    { includeRegionsWithoutKeys: true },
  );
  return {
    timestamps,
    rows: AVALANCHE_PROBLEMS.filter((problem) => shares[problem].some((share) => share > 0)).map((problem) => ({
      problem,
      shares: shares[problem],
    })),
  };
}
