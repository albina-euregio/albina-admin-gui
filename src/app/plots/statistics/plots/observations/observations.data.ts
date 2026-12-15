import { matchesRegion } from "../../core/bulletins";
import type { StatisticsData, StatisticsObservation, StatisticsQuery } from "../../core/plot-definition";
import { countPerDay, localDayTimestamp, mergeSeries } from "../../core/time-series";

export interface ObservationsData {
  timestamps: number[];
  observations: (number | null)[];
  avalanches: (number | null)[];
  /** Daily precipitation sum (mm) of the selected station, `null` if no weather data was loaded. */
  precipitation: (number | null)[] | null;
  stationName: string;
}

export function computeObservations(data: StatisticsData, query: StatisticsQuery): ObservationsData {
  const observations = data.observations.filter(
    (observation) => query.microRegions.length === 0 || matchesRegion(observation.region ?? "", query.microRegions),
  );
  const eventDate = (observation: StatisticsObservation) => localDayTimestamp(observation.eventDate);
  const weather = data.weather?.timestamps.length ? data.weather : null;
  const { timestamps, values } = mergeSeries([
    countPerDay(observations, eventDate),
    countPerDay(
      observations.filter((observation) => observation.type === "Avalanche"),
      eventDate,
    ),
    ...(weather ? [weather] : []),
  ]);
  return {
    timestamps,
    observations: values[0],
    avalanches: values[1],
    precipitation: weather ? values[2] : null,
    stationName: query.stationName,
  };
}
