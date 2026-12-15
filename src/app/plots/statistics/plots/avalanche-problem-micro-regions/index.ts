import { definePlot } from "../../core/plot-definition";
import { avalancheProblemMicroRegionsOption } from "./avalanche-problem-micro-regions.chart";
import { computeAvalancheProblemMicroRegions } from "./avalanche-problem-micro-regions.data";

export const avalancheProblemMicroRegionsPlot = definePlot({
  id: "avalanche-problem-micro-regions",
  category: "region-level",
  type: "heatmap",
  requires: ["bulletins"],
  regionFilter: "regions",
  compute: computeAvalancheProblemMicroRegions,
  isEmpty: (data) => data.rows.length === 0,
  toOption: avalancheProblemMicroRegionsOption,
});
