import { definePlot } from "../../core/plot-definition";
import { dangerRatingMicroRegionsBarsOption } from "./danger-rating-micro-regions-bars.chart";
import { computeDangerRatingMicroRegionsBars } from "./danger-rating-micro-regions-bars.data";

export const dangerRatingMicroRegionsBarsPlot = definePlot({
  id: "danger-rating-micro-regions-bars",
  category: "region-level",
  type: "stacked-bar",
  requires: ["bulletins"],
  regionFilter: "regions",
  compute: computeDangerRatingMicroRegionsBars,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: dangerRatingMicroRegionsBarsOption,
});
