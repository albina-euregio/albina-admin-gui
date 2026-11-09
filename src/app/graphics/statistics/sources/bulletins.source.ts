import type { Bulletin } from "app/models/CAAMLv6";
import type { AlbinaLanguage } from "app/models/text.model";
import type { BulletinsService } from "app/providers/bulletins-service/bulletins.service";
import { lastValueFrom } from "rxjs";

import { isoDateRange, mapWithConcurrency } from "../core/time-series";

/** Number of requests (one per day) {@link loadBulletins} makes. */
export function bulletinRequestCount(startDate: string, endDate: string, regionCodes: readonly string[]): number {
  return regionCodes.length ? isoDateRange(startDate, endDate).length : 0;
}

/** Published bulletins (CAAML v6) of every day in the range, at most 6 requests in parallel. */
export async function loadBulletins(
  bulletinsService: BulletinsService,
  startDate: string,
  endDate: string,
  regionCodes: readonly string[],
  lang: AlbinaLanguage,
  onStep: () => void = () => undefined,
): Promise<Bulletin[]> {
  if (!regionCodes.length) return [];
  const dates = isoDateRange(startDate, endDate).map((date) => Temporal.PlainDate.from(date));
  const perDay = await mapWithConcurrency(dates, 6, async (date) => {
    const bulletins = await lastValueFrom(bulletinsService.loadBulletinsForDate(date, [...regionCodes], lang), {
      defaultValue: [],
    });
    onStep();
    return bulletins;
  });
  return perDay.flat();
}
