import type { AlbinaObservationsService } from "app/observations/observations.service";
import { lastValueFrom } from "rxjs";
import { filter, map, toArray } from "rxjs/operators";

import type { StatisticsObservation } from "../core/plot-definition";
import { chunkDateRange, mapWithConcurrency } from "../core/time-series";
import { toStatisticsObservation } from "./observation-projection";

/** Days per observation request. */
export const OBSERVATION_CHUNK_DAYS = 14;

/** Number of requests (one per chunk) {@link loadObservations} makes. */
export function observationRequestCount(startDate: string, endDate: string): number {
  return chunkDateRange(startDate, endDate, OBSERVATION_CHUNK_DAYS).length;
}

/**
 * Observations of the range, loaded in chunks of 14 days (two at a time) and reduced to the "basic"
 * projection while streaming, so long ranges do not keep the full observation objects in memory.
 */
export async function loadObservations(
  observationsService: AlbinaObservationsService,
  startDate: string,
  endDate: string,
  onStep: () => void = () => undefined,
): Promise<StatisticsObservation[]> {
  const chunks = chunkDateRange(startDate, endDate, OBSERVATION_CHUNK_DAYS);
  const perChunk = await mapWithConcurrency(chunks, 2, async (chunk) => {
    const params = {
      startDate: new Date(`${chunk.start}T00:00:00`).toISOString(),
      endDate: new Date(`${chunk.end}T23:59:59`).toISOString(),
    };
    const projected = await lastValueFrom(
      observationsService.getGenericObservations(params).pipe(
        map((observation) => toStatisticsObservation(observation)),
        filter((observation): observation is StatisticsObservation => observation !== null),
        toArray(),
      ),
      { defaultValue: [] },
    );
    onStep();
    return projected;
  });
  return perChunk.flat();
}
