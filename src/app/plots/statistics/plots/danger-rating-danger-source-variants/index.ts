import { definePlot } from "../../core/plot-definition";
import { dangerRatingDangerSourceVariantsOption } from "./danger-rating-danger-source-variants.chart";
import { computeDangerRatingDangerSourceVariants } from "./danger-rating-danger-source-variants.data";

export const dangerRatingDangerSourceVariantsPlot = definePlot({
  id: "danger-rating-danger-source-variants",
  category: "micro-region-level",
  type: "line",
  requires: ["dangerSourceVariants"],
  regionFilter: "microRegions",
  constraints: { microRegions: [1, 1] },
  compute: computeDangerRatingDangerSourceVariants,
  isEmpty: (data) => data.series.length === 0,
  toOption: dangerRatingDangerSourceVariantsOption,
});
