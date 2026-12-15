import { computeInvolvementsFatalitiesBurials, type IncidentReport } from "app/incidents/incident-report.model";

import type { StatisticsIncident } from "../core/plot-definition";

/**
 * "Basic" projection of an incident report: only the fields the statistics need. Incidents without
 * a date or coordinates cannot be shown and are dropped (`null`).
 *
 * Victims and fatalities are counted from the victim information if there is any, otherwise taken from
 * the stored summary (e.g. of reports that only contain the public data).
 *
 * `regionFor` looks up the micro-region of the coordinates if the report has none.
 */
export function toStatisticsIncident(
  report: Partial<IncidentReport>,
  regionFor: (latitude: number, longitude: number) => string | undefined = () => undefined,
): StatisticsIncident | null {
  const dateTime = report.dateTime ? new Date(report.dateTime).getTime() : Number.NaN;
  const { latitude, longitude } = report;
  if (Number.isNaN(dateTime) || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const summary = report.victimInformation?.length
    ? computeInvolvementsFatalitiesBurials(report)
    : report.involvementsFatalitiesBurials;
  return {
    id: report.id ?? "",
    dateTime,
    latitude: latitude!,
    longitude: longitude!,
    location: report.location || undefined,
    microRegion: report.avalancheRegion || regionFor(latitude!, longitude!) || undefined,
    victims: summary?.numberInvolved ?? 0,
    fatalities: summary?.fatalities ?? 0,
  };
}
