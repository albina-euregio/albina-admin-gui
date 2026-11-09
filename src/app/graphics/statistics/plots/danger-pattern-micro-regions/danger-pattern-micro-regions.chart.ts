import type { EChartsOption } from "echarts";

import { dayHeatmapOption } from "../../core/heatmap";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { DANGER_PATTERNS, type DangerPatternMicroRegionsData } from "./danger-pattern-micro-regions.data";

export function dangerPatternMicroRegionsOption(
  data: DangerPatternMicroRegionsData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return dayHeatmapOption(
    context,
    query,
    context.translate("graphics.plots.danger-pattern-micro-regions.title"),
    context.translate("graphics.axis.dangerPatterns"),
    data.timestamps,
    DANGER_PATTERNS.map((pattern) => ({ label: `DP${pattern}`, values: data.shares[pattern] })),
  );
}
