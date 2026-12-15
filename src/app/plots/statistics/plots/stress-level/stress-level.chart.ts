import type { EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, seriesColor, timeAxis, valueAxis } from "../../core/chart-helpers";
import { dangerRatingAxis, formatDangerLevel } from "../../core/danger-rating";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { StressLevelData } from "./stress-level.data";

export function stressLevelOption(
  data: StressLevelData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return {
    ...baseOption(context, context.translate("plots.plots.stress-level.title")),
    xAxis: timeAxis(context, query),
    yAxis: [
      dangerRatingAxis(context),
      valueAxis(context.translate("plots.axis.stressLevel"), {
        min: 0,
        max: 100,
        position: "right",
        splitLine: { show: false },
      }),
    ],
    series: [
      {
        type: "line",
        name: context.translate("plots.series.highestDangerRating"),
        color: "#000000",
        yAxisIndex: 0,
        z: 3,
        showSymbol: false,
        lineStyle: { width: 1.5 },
        tooltip: { valueFormatter: (value) => formatDangerLevel(value as number) },
        data: toPoints(data.timestamps, data.dangerLevel, query),
      } satisfies LineSeriesOption,
      ...data.stress.map((values, index): LineSeriesOption => ({
        type: "line",
        name: context.translate("plots.series.forecaster", { number: index + 1 }),
        color: seriesColor(index),
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { width: 0.75, opacity: 0.8 },
        data: toPoints(data.timestamps, values, query),
      })),
    ],
  };
}
