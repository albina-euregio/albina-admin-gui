import type { EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, seriesColor, timeAxis } from "../../core/chart-helpers";
import { dangerRatingAxis, formatDangerLevel } from "../../core/danger-rating";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { DangerRatingData } from "./danger-rating.data";

export function dangerRatingOption(
  data: DangerRatingData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return {
    ...baseOption(context, context.translate("statistics.plots.danger-rating.title")),
    tooltip: { trigger: "axis", confine: true, valueFormatter: (value) => formatDangerLevel(value as number) },
    xAxis: timeAxis(context, query),
    yAxis: dangerRatingAxis(context),
    series: data.series.map(({ microRegion, daily }, index): LineSeriesOption => ({
      type: "line",
      name: microRegion ? context.regionName(microRegion) : context.translate("statistics.series.highestDangerRating"),
      color: seriesColor(index),
      data: toPoints(daily.timestamps, daily.values),
      showSymbol: daily.timestamps.length < 60,
      connectNulls: false,
    })),
  };
}
