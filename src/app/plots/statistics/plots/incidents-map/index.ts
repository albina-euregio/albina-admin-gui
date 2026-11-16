import { definePlot } from "../../core/plot-definition";
import { incidentsMapOption } from "./incidents-map.chart";
import { computeIncidentsMap } from "./incidents-map.data";

export const incidentsMapPlot = definePlot({
  id: "incidents-map",
  category: "incident-level",
  type: "map",
  requires: ["incidents", "microRegionOutlines"],
  regionFilter: "microRegions",
  constraints: { microRegions: [0, Infinity] },
  compute: computeIncidentsMap,
  isEmpty: (data) => data.outlines.features.length === 0,
  toOption: incidentsMapOption,
});
