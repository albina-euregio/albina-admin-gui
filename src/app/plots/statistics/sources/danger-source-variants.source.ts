import type { DangerSourcesService } from "app/danger-sources/danger-sources.service";
import type { DangerSourceVariantModel } from "app/danger-sources/models/danger-source-variant.model";
import { lastValueFrom } from "rxjs";

import { isoDateRange, mapWithConcurrency } from "../core/time-series";

/**
 * Danger source variants valid for every day in the range for the given region. The variants for day D
 * are valid from D-1 17:00 (Europe/Vienna) to D 17:00, so they are requested with the previous date.
 */
export async function loadDangerSourceVariants(
  dangerSourcesService: DangerSourcesService,
  startDate: string,
  endDate: string,
  region: string,
  onStep: () => void = () => undefined,
): Promise<DangerSourceVariantModel[]> {
  if (!region) return [];
  const dates = isoDateRange(startDate, endDate).map(
    (date) =>
      new Date(
        Temporal.PlainDate.from(date)
          .subtract({ days: 1 })
          .toZonedDateTime({ plainTime: "17:00:00", timeZone: "Europe/Vienna" }).epochMilliseconds,
      ),
  );
  const perDay = await mapWithConcurrency(dates, 6, async (date) => {
    const variants = await lastValueFrom(dangerSourcesService.loadDangerSourceVariants([date, undefined], region), {
      defaultValue: [],
    });
    onStep();
    return variants;
  });
  return perDay.flat();
}
