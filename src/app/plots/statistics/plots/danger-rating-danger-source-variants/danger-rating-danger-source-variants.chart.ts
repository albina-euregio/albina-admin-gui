import type { EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, seriesColor, timeAxis } from "../../core/chart-helpers";
import { dangerRatingAxis, formatDangerLevel } from "../../core/danger-rating";
import type { VariantSeriesData } from "../../core/danger-source-variants";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";

export function dangerRatingDangerSourceVariantsOption(
  data: VariantSeriesData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  return {
    ...baseOption(
      context,
      context.translate("plots.plots.danger-rating-danger-source-variants.title"),
      data.microRegion ? context.regionName(data.microRegion) : undefined,
    ),
    tooltip: { trigger: "axis", confine: true, valueFormatter: (value) => formatDangerLevel(value as number) },
    xAxis: timeAxis(context, query),
    yAxis: dangerRatingAxis(context),
    series: data.series.map((series, index): LineSeriesOption => ({
      type: "line",
      name: series.name,
      color: seriesColor(index),
      data: toPoints(data.timestamps, series.values, query),
      showSymbol: data.timestamps.length < 60,
    })),
  };
}
