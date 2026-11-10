import { definePlot } from "../../core/plot-definition";
import { avalancheActivityIndexOption } from "./avalanche-activity-index.chart";
import { computeAvalancheActivityIndex } from "./avalanche-activity-index.data";

export const avalancheActivityIndexPlot = definePlot({
  id: "avalanche-activity-index",
  category: "micro-region-level",
  type: "bar",
  requires: ["observations"],
  regionFilter: "microRegions",
  constraints: { microRegions: [0, Infinity] },
  compute: computeAvalancheActivityIndex,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: avalancheActivityIndexOption,
});
