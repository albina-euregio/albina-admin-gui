import type { MatrixInformationModel } from "app/models/matrix-information.model";

import { variantSeriesPerDay, type VariantSeriesData } from "../../core/danger-source-variants";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";

export type MatrixParameterKey = keyof Pick<
  MatrixInformationModel,
  "snowpackStabilityValue" | "frequencyValue" | "avalancheSizeValue"
>;

/** Slider value (0–100) of one EAWS matrix parameter per danger source and day. */
export function computeMatrixParameter(
  key: MatrixParameterKey,
  data: StatisticsData,
  query: StatisticsQuery,
): VariantSeriesData {
  return variantSeriesPerDay(data.dangerSourceVariants, query.microRegions[0], (variant) => {
    const value = variant.eawsMatrixInformation?.[key];
    return typeof value === "number" ? value : null;
  });
}
