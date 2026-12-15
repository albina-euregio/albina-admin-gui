import type { EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, formatNumber, seriesColor, timeAxis, valueAxis } from "../../core/chart-helpers";
import type { VariantSeriesData } from "../../core/danger-source-variants";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";

export interface MatrixParameterClasses {
  /** i18n keys of the classes from low (0) to high (100). */
  labels: readonly string[];
  /** Background colours of the classes, same order as `labels`. */
  colors: readonly string[];
}

export function matrixParameterOption(
  plotId: string,
  axisKey: string,
  classes: MatrixParameterClasses,
  data: VariantSeriesData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  const width = 100 / classes.labels.length;
  const centers = classes.labels.map((_, index) => width * (index + 0.5));
  const labelByCenter = new Map(centers.map((center, index) => [center, context.translate(classes.labels[index])]));
  const bands = classes.colors.map((color, index) => [
    { yAxis: width * index, itemStyle: { color } },
    { yAxis: width * (index + 1) },
  ]);

  return {
    ...baseOption(
      context,
      context.translate(`plots.plots.${plotId}.title`),
      data.microRegion ? context.regionName(data.microRegion) : undefined,
    ),
    tooltip: { trigger: "axis", confine: true, valueFormatter: (value) => formatNumber(context, value as number, 0) },
    xAxis: timeAxis(context, query),
    yAxis: valueAxis(context.translate(axisKey), {
      min: 0,
      max: 100,
      axisLabel: { customValues: centers, formatter: (value: number) => labelByCenter.get(value) ?? "" },
      axisTick: { customValues: classes.labels.map((_, index) => width * index) },
    }),
    series: data.series.map((series, index): LineSeriesOption => ({
      type: "line",
      name: series.name,
      color: seriesColor(index),
      data: toPoints(data.timestamps, series.values, query),
      showSymbol: data.timestamps.length < 60,
      markArea: index === 0 ? { silent: true, data: bands as never } : undefined,
    })),
  };
}
