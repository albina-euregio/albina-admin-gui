import type { EChartsOption } from "echarts";

import { dayHeatmapOption } from "../../core/heatmap";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import type { AvalancheProblemMicroRegionsData } from "./avalanche-problem-micro-regions.data";

export function avalancheProblemMicroRegionsOption(
  data: AvalancheProblemMicroRegionsData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return dayHeatmapOption(
    context,
    query,
    context.translate("graphics.plots.avalanche-problem-micro-regions.title"),
    context.translate("graphics.axis.avalancheProblems"),
    data.timestamps,
    data.rows.map((row) => ({
      label: context.translate(`graphics.avalancheProblem.${row.problem}`),
      icon: context.icons.avalancheProblem[row.problem],
      values: row.shares,
    })),
  );
}
