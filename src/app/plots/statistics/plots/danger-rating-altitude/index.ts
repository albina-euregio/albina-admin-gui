import { definePlot } from "../../core/plot-definition";
import { dangerRatingAltitudeOption } from "./danger-rating-altitude.chart";
import { computeDangerRatingAltitude } from "./danger-rating-altitude.data";

export const dangerRatingAltitudePlot = definePlot({
  id: "danger-rating-altitude",
  category: "micro-region-level",
  type: "heatmap",
  requires: ["bulletins"],
  regionFilter: "microRegions",
  constraints: { microRegions: [1, 1] },
  compute: computeDangerRatingAltitude,
  isEmpty: (data) => data.bands.length === 0,
  toOption: dangerRatingAltitudeOption,
});
