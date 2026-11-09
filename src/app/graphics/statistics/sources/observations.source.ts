import type { AlbinaObservationsService } from "app/observations/observations.service";
import { lastValueFrom } from "rxjs";
import { filter, map, toArray } from "rxjs/operators";

import type { StatisticsObservation } from "../core/plot-definition";
import { chunkDateRange } from "../core/time-series";
import { toStatisticsObservation } from "./observation-projection";

/**
 * Observations of the range, loaded in chunks of 14 days and reduced to the "basic" projection
 * while streaming, so long ranges do not keep the full observation objects in memory.
 */
export async function loadObservations(
  observationsService: AlbinaObservationsService,
  startDate: string,
  endDate: string,
): Promise<StatisticsObservation[]> {
  const observations: StatisticsObservation[] = [];
  for (const chunk of chunkDateRange(startDate, endDate, 14)) {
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
    observations.push(...projected);
  }
  return observations;
}
