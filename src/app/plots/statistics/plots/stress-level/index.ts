import { definePlot } from "../../core/plot-definition";
import { stressLevelOption } from "./stress-level.chart";
import { computeStressLevel } from "./stress-level.data";

export const stressLevelPlot = definePlot({
  id: "stress-level",
  category: "region-level",
  type: "line",
  requires: ["bulletins", "stress"],
  regionFilter: "regions",
  constraints: { userRegionOnly: true },
  compute: computeStressLevel,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: stressLevelOption,
});
