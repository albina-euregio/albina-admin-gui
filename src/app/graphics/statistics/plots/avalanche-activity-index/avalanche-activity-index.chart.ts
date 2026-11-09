import type { BarSeriesOption, EChartsOption, LineSeriesOption } from "echarts";

import { baseOption, formatNumber, timeAxis, valueAxis } from "../../core/chart-helpers";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import { type AvalancheActivityIndexData, TRIGGER_TYPES } from "./avalanche-activity-index.data";

const TRIGGER_COLORS: Record<(typeof TRIGGER_TYPES)[number], string> = {
  spontaneous: "#8727b3",
  artificial: "#3b5bdb",
  unknown: "#99a3ad",
};

export function avalancheActivityIndexOption(
  data: AvalancheActivityIndexData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  const indexSeries: LineSeriesOption = {
    type: "line",
    name: context.translate("statistics.series.avalancheActivityIndex"),
    color: "#799418",
    yAxisIndex: 0,
    z: 3,
    areaStyle: { opacity: 0.25 },
    showSymbol: false,
    data: toPoints(data.timestamps, data.index),
  };
  const triggerSeries = TRIGGER_TYPES.map((trigger): BarSeriesOption => ({
    type: "bar",
    name: context.translate(`statistics.series.trigger.${trigger}`),
    color: TRIGGER_COLORS[trigger],
    yAxisIndex: 1,
    stack: "triggers",
    barMaxWidth: 24,
    itemStyle: { opacity: 0.7 },
    data: toPoints(data.timestamps, data.triggers[trigger]),
  }));
  return {
    ...baseOption(context, context.translate("statistics.plots.avalanche-activity-index.title")),
    tooltip: { trigger: "axis", confine: true, valueFormatter: (value) => formatNumber(context, value as number, 2) },
    xAxis: timeAxis(context, query),
    yAxis: [
      valueAxis(context.translate("statistics.axis.avalancheActivityIndex"), { min: 0 }),
      valueAxis(context.translate("statistics.axis.avalancheCount"), {
        min: 0,
        minInterval: 1,
        position: "right",
        splitLine: { show: false },
      }),
    ],
    series: [...triggerSeries, indexSeries],
  };
}
