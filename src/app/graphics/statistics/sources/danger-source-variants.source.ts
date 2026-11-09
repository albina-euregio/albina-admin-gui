import type { DangerSourcesService } from "app/danger-sources/danger-sources.service";
import type { DangerSourceVariantModel } from "app/danger-sources/models/danger-source-variant.model";
import { lastValueFrom } from "rxjs";

import { isoDateRange, mapWithConcurrency } from "../core/time-series";

/** Danger source variants of every day (17:00 Europe/Vienna) for the given region. */
export async function loadDangerSourceVariants(
  dangerSourcesService: DangerSourcesService,
  startDate: string,
  endDate: string,
  region: string,
): Promise<DangerSourceVariantModel[]> {
  if (!region) return [];
  const dates = isoDateRange(startDate, endDate).map(
    (date) =>
      new Date(
        Temporal.PlainDate.from(date).toZonedDateTime({ plainTime: "17:00:00", timeZone: "Europe/Vienna" })
          .epochMilliseconds,
      ),
  );
  const perDay = await mapWithConcurrency(dates, 6, (date) =>
    lastValueFrom(dangerSourcesService.loadDangerSourceVariants([date, undefined], region), { defaultValue: [] }),
  );
  return perDay.flat();
}
