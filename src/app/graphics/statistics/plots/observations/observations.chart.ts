import type { BarSeriesOption, EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, formatNumber, timeAxis, valueAxis } from "../../core/chart-helpers";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { ObservationsData } from "./observations.data";

export function observationsOption(
  data: ObservationsData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  const bar = (name: string, color: string, values: (number | null)[]): BarSeriesOption => ({
    type: "bar",
    name,
    color,
    yAxisIndex: 0,
    barMaxWidth: 24,
    barGap: "0%",
    data: toPoints(data.timestamps, values),
  });
  const series: (BarSeriesOption | LineSeriesOption)[] = [
    bar(context.translate("graphics.series.observations"), "#6aafd5", data.observations),
    bar(context.translate("graphics.series.avalanches"), "#d56a6a", data.avalanches),
  ];
  if (data.precipitation) {
    series.push({
      type: "line",
      name: context.translate("graphics.series.precipitation"),
      color: "#4108dd",
      yAxisIndex: 1,
      showSymbol: false,
      areaStyle: { opacity: 0.12 },
      data: toPoints(data.timestamps, data.precipitation),
    });
  }
  return {
    ...baseOption(
      context,
      context.translate("graphics.plots.observations.title"),
      data.precipitation ? data.stationName : undefined,
    ),
    tooltip: { trigger: "axis", confine: true, valueFormatter: (value) => formatNumber(context, value as number) },
    xAxis: timeAxis(context, query),
    yAxis: [
      valueAxis(context.translate("graphics.axis.count"), { min: 0, minInterval: 1 }),
      valueAxis(context.translate("graphics.axis.precipitation"), {
        min: 0,
        position: "right",
        splitLine: { show: false },
        show: !!data.precipitation,
      }),
    ],
    series,
  };
}
