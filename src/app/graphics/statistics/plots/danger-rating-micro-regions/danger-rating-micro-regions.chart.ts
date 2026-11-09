import type { EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, formatNumber, percentAxis, timeAxis } from "../../core/chart-helpers";
import { DANGER_LEVELS, dangerColor, dangerRatingLabel, dangerStroke } from "../../core/danger-rating";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { DangerRatingMicroRegionsData } from "./danger-rating-micro-regions.data";

export function dangerRatingMicroRegionsOption(
  data: DangerRatingMicroRegionsData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return {
    ...baseOption(context, context.translate("statistics.plots.danger-rating-micro-regions.title")),
    tooltip: {
      trigger: "axis",
      confine: true,
      valueFormatter: (value) => `${formatNumber(context, value as number, 0)} %`,
    },
    xAxis: timeAxis(context, query),
    yAxis: percentAxis(context.translate("statistics.axis.affectedMicroRegions")),
    series: DANGER_LEVELS.map((level): LineSeriesOption => ({
      type: "line",
      name: dangerRatingLabel(context, level),
      color: dangerStroke(level),
      showSymbol: false,
      areaStyle: { color: dangerColor(level), opacity: 0.15 },
      data: toPoints(data.timestamps, data.shares[level]),
    })),
  };
}
