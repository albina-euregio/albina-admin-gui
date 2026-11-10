import { definePlot } from "../../core/plot-definition";
import { dangerPatternMicroRegionsOption } from "./danger-pattern-micro-regions.chart";
import { computeDangerPatternMicroRegions } from "./danger-pattern-micro-regions.data";

export const dangerPatternMicroRegionsPlot = definePlot({
  id: "danger-pattern-micro-regions",
  category: "region-level",
  type: "heatmap",
  requires: ["bulletins"],
  regionFilter: "regions",
  compute: computeDangerPatternMicroRegions,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: dangerPatternMicroRegionsOption,
});
