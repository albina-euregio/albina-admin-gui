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
    category: "daily",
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
  matrixParameterPlot("danger-source-variants-stability", "snowpackStabilityValue", "graphics.axis.snowpackStability", {
    labels: [
      "graphics.matrix.snowpackStability.good",
      "graphics.matrix.snowpackStability.fair",
      "graphics.matrix.snowpackStability.poor",
      "graphics.matrix.snowpackStability.very_poor",
    ],
    colors: [GREEN, YELLOW, ORANGE, RED],
  }),
  matrixParameterPlot("danger-source-variants-frequency", "frequencyValue", "graphics.axis.frequency", {
    labels: [
      "graphics.matrix.frequency.none",
      "graphics.matrix.frequency.few",
      "graphics.matrix.frequency.some",
      "graphics.matrix.frequency.many",
    ],
    colors: [GREEN, YELLOW, ORANGE, RED],
  }),
  matrixParameterPlot("danger-source-variants-avalanche-size", "avalancheSizeValue", "graphics.axis.avalancheSize", {
    labels: [
      "graphics.matrix.avalancheSize.small",
      "graphics.matrix.avalancheSize.medium",
      "graphics.matrix.avalancheSize.large",
      "graphics.matrix.avalancheSize.very_large",
      "graphics.matrix.avalancheSize.extreme",
    ],
    colors: [GREEN, YELLOW, AMBER, ORANGE, RED],
  }),
] as PlotDefinition<unknown>[];
