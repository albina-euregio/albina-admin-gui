import { definePlot } from "../../core/plot-definition";
import { dangerRatingOption } from "./danger-rating.chart";
import { computeDangerRating } from "./danger-rating.data";

export const dangerRatingPlot = definePlot({
  id: "danger-rating",
  category: "micro-region-level",
  type: "line",
  requires: ["bulletins"],
  regionFilter: "microRegions",
  constraints: { microRegions: [0, Infinity] },
  compute: computeDangerRating,
  isEmpty: (data) => data.series.every((s) => s.daily.timestamps.length === 0),
  toOption: dangerRatingOption,
});
