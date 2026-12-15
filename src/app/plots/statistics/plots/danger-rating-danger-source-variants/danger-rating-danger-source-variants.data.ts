import { dangerLevel, modificatorOffset } from "../../core/danger-rating";
import { variantSeriesPerDay, type VariantSeriesData } from "../../core/danger-source-variants";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

/** Danger level of every danger source per day, shifted by ±0.33 for the `minus`/`plus` modificator. */
export function computeDangerRatingDangerSourceVariants(
  data: StatisticsData,
  query: StatisticsQuery,
): VariantSeriesData {
  return variantSeriesPerDay(data.dangerSourceVariants, query.microRegions[0], (variant) => {
    const level = dangerLevel(variant.eawsMatrixInformation?.dangerRating);
    return level ? level + modificatorOffset(variant.eawsMatrixInformation?.dangerRatingModificator) : null;
  });
}
