import { definePlot } from "../../core/plot-definition";
import { observationsOption } from "./observations.chart";
import { computeObservations } from "./observations.data";

export const observationsPlot = definePlot({
  id: "observations",
  category: "daily",
  type: "bar",
  requires: ["observations", "weather"],
  regionFilter: "microRegions",
  constraints: { microRegions: [0, Infinity] },
  compute: computeObservations,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: observationsOption,
});
