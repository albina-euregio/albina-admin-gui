import { fetchSMET } from "@albina-euregio/linea/providers";

import { type DailySeries, sumPerDay } from "../core/time-series";

/** Daily precipitation sum (`PSUM`, mm) of a SMET station, restricted to the range. */
export async function loadWeather(stationUrl: string, startDate: string, endDate: string): Promise<DailySeries | null> {
  if (!stationUrl) return null;
  const station = await fetchSMET(stationUrl);
  const psum = station.values.PSUM;
  if (!psum) return null;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T23:59:59Z`);
  const indices = station.timestamps
    .map((_, i) => i)
    .filter((i) => {
      const t = station.timestamps[i];
      return t >= start && t <= end && Number.isFinite(psum[i]);
    });
  return sumPerDay(
    indices,
    (i) => station.timestamps[i],
    (i) => psum[i],
  );
}
