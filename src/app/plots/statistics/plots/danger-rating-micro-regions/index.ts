import { definePlot } from "../../core/plot-definition";
import { dangerRatingMicroRegionsOption } from "./danger-rating-micro-regions.chart";
import { computeDangerRatingMicroRegions } from "./danger-rating-micro-regions.data";

export const dangerRatingMicroRegionsPlot = definePlot({
  id: "danger-rating-micro-regions",
  category: "region-level",
  type: "line",
  requires: ["bulletins"],
  regionFilter: "regions",
  compute: computeDangerRatingMicroRegions,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: dangerRatingMicroRegionsOption,
});
