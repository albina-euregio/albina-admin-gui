import type { Bulletin } from "app/models/CAAMLv6";
import type { AlbinaLanguage } from "app/models/text.model";
import type { BulletinsService } from "app/providers/bulletins-service/bulletins.service";
import { lastValueFrom } from "rxjs";

import { isoDateRange, mapWithConcurrency } from "../core/time-series";

/** Published bulletins (CAAML v6) of every day in the range, at most 6 requests in parallel. */
export async function loadBulletins(
  bulletinsService: BulletinsService,
  startDate: string,
  endDate: string,
  regionCodes: readonly string[],
  lang: AlbinaLanguage,
): Promise<Bulletin[]> {
  if (!regionCodes.length) return [];
  const dates = isoDateRange(startDate, endDate).map((date) => Temporal.PlainDate.from(date));
  const perDay = await mapWithConcurrency(dates, 6, (date) =>
    lastValueFrom(bulletinsService.loadBulletinsForDate(date, [...regionCodes], lang), { defaultValue: [] }),
  );
  return perDay.flat();
}
