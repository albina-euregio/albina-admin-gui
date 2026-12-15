import { definePlot } from "../../core/plot-definition";
import { dangerRatingDistributionOption } from "./danger-rating-distribution.chart";
import { computeDangerRatingDistribution } from "./danger-rating-distribution.data";

export const dangerRatingDistributionPlot = definePlot({
  id: "danger-rating-distribution",
  category: "region-level",
  type: "histogram",
  requires: ["bulletins", "reference"],
  regionFilter: "regions",
  compute: computeDangerRatingDistribution,
  isEmpty: (data) => data.total === 0,
  toOption: (data, context) => dangerRatingDistributionOption(data, context),
});
