import { definePlot } from "../../core/plot-definition";
import { observationsMicroRegionsOption } from "./observations-micro-regions.chart";
import { computeObservationsMicroRegions } from "./observations-micro-regions.data";

export const observationsMicroRegionsPlot = definePlot({
  id: "observations-micro-regions",
  category: "micro-region-level",
  type: "map",
  requires: ["observations", "microRegionOutlines"],
  regionFilter: "microRegions",
  constraints: { microRegions: [0, Infinity] },
  compute: computeObservationsMicroRegions,
  isEmpty: (data) => data.counts.length === 0,
  toOption: observationsMicroRegionsOption,
});
