import { selectedOutlines } from "../../core/map";
import type {
  MicroRegionOutlines,
  StatisticsData,
  StatisticsIncident,
  StatisticsQuery,
} from "../../core/plot-definition";

/** Victim counts are shown on a scale from 1 to 5 (5 or more victims). */
export const MAX_VICTIM_SCALE = 5;

export interface IncidentsMapRegion {
  id: string;
  incidents: number;
  /** People involved in the incidents of the micro-region. */
  victims: number;
}

export interface IncidentsMapPoint extends StatisticsIncident {
  /** Victim count on the scale 1–5, used for the point size. */
  victimScale: number;
  fatal: boolean;
}

export interface IncidentsMapData {
  /** Outlines of the shown micro-regions. */
  outlines: MicroRegionOutlines;
  /** In the order of `outlines`. */
  regions: IncidentsMapRegion[];
  /** Incidents in the shown micro-regions and the selected period, oldest first. */
  incidents: IncidentsMapPoint[];
}

export function victimScale(victims: number): number {
  return Math.min(MAX_VICTIM_SCALE, Math.max(1, Math.round(victims)));
}

/**
 * Recorded avalanches of the incident database in the selected micro-regions (all micro-regions of the map
 * if none is selected) and period, with the number of incidents and people involved per micro-region.
 */
export function computeIncidentsMap(data: StatisticsData, query: StatisticsQuery): IncidentsMapData {
  const outlines = selectedOutlines(data, query);
  const ids = new Set(outlines.features.map((feature) => feature.properties.id));
  const start = Date.parse(`${query.startDate}T00:00:00`);
  const end = Date.parse(`${query.endDate}T23:59:59.999`);
  const incidents = data.incidents
    .filter((incident) => incident.microRegion && ids.has(incident.microRegion))
    .filter((incident) => incident.dateTime >= start && incident.dateTime <= end)
    .map((incident) => ({ ...incident, victimScale: victimScale(incident.victims), fatal: incident.fatalities > 0 }))
    .sort((a, b) => a.dateTime - b.dateTime);
  const regions = [...ids].map((id) => {
    const inRegion = incidents.filter((incident) => incident.microRegion === id);
    return {
      id,
      incidents: inRegion.length,
      victims: inRegion.reduce((sum, incident) => sum + incident.victims, 0),
    };
  });
  return { outlines, regions, incidents };
}
