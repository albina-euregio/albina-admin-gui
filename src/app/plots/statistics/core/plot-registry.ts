import { avalancheActivityIndexPlot } from "../plots/avalanche-activity-index";
import { avalancheProblemMicroRegionsPlot } from "../plots/avalanche-problem-micro-regions";
import { dangerPatternMicroRegionsPlot } from "../plots/danger-pattern-micro-regions";
import { dangerRatingPlot } from "../plots/danger-rating";
import { dangerRatingAltitudePlot } from "../plots/danger-rating-altitude";
import { dangerRatingDangerSourceVariantsPlot } from "../plots/danger-rating-danger-source-variants";
import { dangerRatingDistributionPlot } from "../plots/danger-rating-distribution";
import { dangerRatingMicroRegionsPlot } from "../plots/danger-rating-micro-regions";
import { dangerRatingMicroRegionsBarsPlot } from "../plots/danger-rating-micro-regions-bars";
import { matrixParameterPlots } from "../plots/danger-source-variants-matrix-parameter";
import { incidentsMapPlot } from "../plots/incidents-map";
import { observationsPlot } from "../plots/observations";
import { observationsMicroRegionsPlot } from "../plots/observations-micro-regions";
import { productsPlot } from "../plots/products";
import { stressLevelPlot } from "../plots/stress-level";
import type { PlotCategory, PlotDefinition } from "./plot-definition";

/**
 * All available plots, in display order. To add a plot, create a folder in `plots/` with a
 * `<id>.data.ts`, a `<id>.chart.ts` and an `index.ts` exporting the definition, register it here
 * and add the i18n keys `plots.plots.<id>.{title,description}`.
 */
export const STATISTICS_PLOTS: readonly PlotDefinition<unknown>[] = [
  observationsPlot,
  observationsMicroRegionsPlot,
  avalancheActivityIndexPlot,
  dangerRatingPlot,
  dangerRatingAltitudePlot,
  dangerRatingDangerSourceVariantsPlot,
  ...matrixParameterPlots,
  dangerRatingMicroRegionsBarsPlot,
  dangerRatingMicroRegionsPlot,
  dangerRatingDistributionPlot,
  dangerPatternMicroRegionsPlot,
  avalancheProblemMicroRegionsPlot,
  productsPlot,
  stressLevelPlot,
  incidentsMapPlot,
] as readonly PlotDefinition<unknown>[];

export function plotsOfCategory(category: PlotCategory): PlotDefinition<unknown>[] {
  return STATISTICS_PLOTS.filter((plot) => plot.category === category);
}

export function findPlot(id: string): PlotDefinition<unknown> | undefined {
  return STATISTICS_PLOTS.find((plot) => plot.id === id);
}
