import { definePlot, type PlotDefinition } from "../../core/plot-definition";
import { type MatrixParameterClasses, matrixParameterOption } from "./matrix-parameter.chart";
import { computeMatrixParameter, type MatrixParameterKey } from "./matrix-parameter.data";

const GREEN = "rgba(0, 160, 0, 0.10)";
const YELLOW = "rgba(194, 248, 0, 0.12)";
const ORANGE = "rgba(226, 83, 0, 0.18)";
const AMBER = "rgba(250, 176, 5, 0.16)";
const RED = "rgba(255, 0, 0, 0.20)";

/**
 * All three matrix parameter plots share data and chart code and only differ by the parameter
 * and its classes (the equivalent of LINEA's `DangerSourceVariantsMatrixParameter` base class).
 */
function matrixParameterPlot(id: string, key: MatrixParameterKey, axisKey: string, classes: MatrixParameterClasses) {
  return definePlot({
    id,
    category: "micro-region-level",
    type: "line",
    requires: ["dangerSourceVariants"],
    regionFilter: "microRegions",
    constraints: { microRegions: [1, 1] },
    compute: (data, query) => computeMatrixParameter(key, data, query),
    isEmpty: (data) => data.series.length === 0,
    toOption: (data, context, query) => matrixParameterOption(id, axisKey, classes, data, context, query),
  });
}

export const matrixParameterPlots: PlotDefinition<unknown>[] = [
  matrixParameterPlot("danger-source-variants-stability", "snowpackStabilityValue", "plots.axis.snowpackStability", {
    labels: [
      "plots.matrix.snowpackStability.good",
      "plots.matrix.snowpackStability.fair",
      "plots.matrix.snowpackStability.poor",
      "plots.matrix.snowpackStability.very_poor",
    ],
    colors: [GREEN, YELLOW, ORANGE, RED],
  }),
  matrixParameterPlot("danger-source-variants-frequency", "frequencyValue", "plots.axis.frequency", {
    labels: [
      "plots.matrix.frequency.none",
      "plots.matrix.frequency.few",
      "plots.matrix.frequency.some",
      "plots.matrix.frequency.many",
    ],
    colors: [GREEN, YELLOW, ORANGE, RED],
  }),
  matrixParameterPlot("danger-source-variants-avalanche-size", "avalancheSizeValue", "plots.axis.avalancheSize", {
    labels: [
      "plots.matrix.avalancheSize.small",
      "plots.matrix.avalancheSize.medium",
      "plots.matrix.avalancheSize.large",
      "plots.matrix.avalancheSize.very_large",
      "plots.matrix.avalancheSize.extreme",
    ],
    colors: [GREEN, YELLOW, AMBER, ORANGE, RED],
  }),
] as PlotDefinition<unknown>[];
