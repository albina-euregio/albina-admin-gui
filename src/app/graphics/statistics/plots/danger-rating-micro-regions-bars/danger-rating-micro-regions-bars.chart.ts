import type { BarSeriesOption, EChartsOption } from "echarts";

import { baseOption, formatNumber, percentAxis, timeAxis } from "../../core/chart-helpers";
import { DANGER_LEVELS, dangerColor, dangerRatingLabel } from "../../core/danger-rating";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { DangerRatingMicroRegionsBarsData } from "./danger-rating-micro-regions-bars.data";

export function dangerRatingMicroRegionsBarsOption(
  data: DangerRatingMicroRegionsBarsData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return {
    ...baseOption(context, context.translate("statistics.plots.danger-rating-micro-regions-bars.title")),
    tooltip: {
      trigger: "axis",
      confine: true,
      valueFormatter: (value) => `${formatNumber(context, value as number, 0)} %`,
    },
    xAxis: timeAxis(context, query),
    yAxis: percentAxis(context.translate("statistics.axis.affectedMicroRegions")),
    series: DANGER_LEVELS.map((level): BarSeriesOption => ({
      type: "bar",
      name: dangerRatingLabel(context, level),
      color: dangerColor(level),
      stack: "levels",
      barCategoryGap: "10%",
      itemStyle: { borderColor: "rgba(0, 0, 0, 0.25)", borderWidth: 0.5 },
      data: toPoints(data.timestamps, data.shares[level]),
    })),
  };
}
