import { inject, Injectable } from "@angular/core";
import { IncidentService } from "app/incidents/incident.service";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { getRegionForLatLng, initAugmentRegion } from "app/providers/regions-service/augmentRegion";
import { lastValueFrom } from "rxjs";

import type { StatisticsIncident } from "../core/plot-definition";
import { chunkBySeason, mapWithConcurrency } from "../core/time-series";
import { toStatisticsIncident } from "./incident-projection";

/**
 * Incidents (recorded avalanches) of the incident database for the statistics, reduced to the
 * {@link StatisticsIncident} projection. One request per region and season of the range.
 */
@Injectable()
export class IncidentDataService {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly incidentService = inject(IncidentService);

  /** Regions whose incidents are loaded: the internal regions of the user, like the micro-region map. */
  regionCodes(): string[] {
    return this.authenticationService.getInternalRegionsWithoutSuperRegions();
  }

  /** Number of requests {@link load} makes. */
  requestCount(startDate: string, endDate: string, regionCodes = this.regionCodes()): number {
    return chunkBySeason(startDate, endDate).length * regionCodes.length;
  }

  async load(
    startDate: string,
    endDate: string,
    regionCodes = this.regionCodes(),
    onStep: () => void = () => undefined,
  ): Promise<StatisticsIncident[]> {
    await initAugmentRegion();
    const requests = regionCodes.flatMap((region) =>
      chunkBySeason(startDate, endDate).map((chunk) => ({ region, ...chunk })),
    );
    const perRequest = await mapWithConcurrency(requests, 4, async ({ region, start, end }) => {
      const reports = await lastValueFrom(
        this.incidentService.getIncidents(region, new Date(`${start}T00:00:00`), new Date(`${end}T00:00:00`)),
        { defaultValue: [] },
      );
      onStep();
      return reports;
    });
    // an incident may be listed for several regions
    const byId = new Map<string, StatisticsIncident>();
    for (const report of perRequest.flat()) {
      const incident = toStatisticsIncident(report, (latitude, longitude) =>
        getRegionForLatLng({ latitude, longitude }),
      );
      if (incident) byId.set(incident.id || crypto.randomUUID(), incident);
    }
    return [...byId.values()];
  }
}
