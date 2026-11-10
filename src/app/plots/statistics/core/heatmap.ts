import type { EChartsOption, HeatmapSeriesOption, YAXisComponentOption } from "echarts";

import { baseOption, formatDay, formatLongDay, formatNumber, HEATMAP_COLORS } from "./chart-helpers";
import type { PlotRenderContext, StatisticsQuery } from "./plot-definition";
import { isoDateRange } from "./time-series";

export interface HeatmapRow {
  label: string;
  /** Optional icon (data URL) shown instead of the label on the axis. */
  icon?: string;
  /** Aligned with the `timestamps` passed to {@link dayHeatmapOption}. */
  values: readonly number[];
}

/**
 * Day × category heatmap of percentages. The x axis covers every day of the query, so gaps stay visible.
 */
export function dayHeatmapOption(
  context: PlotRenderContext,
  query: StatisticsQuery,
  title: string,
  axisName: string,
  timestamps: readonly number[],
  rows: readonly HeatmapRow[],
): EChartsOption {
  const days = isoDateRange(query.startDate, query.endDate).map((date) => Date.parse(`${date}T00:00:00Z`));
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const data: [number, number, number][] = [];
  rows.forEach((row, rowIndex) =>
    timestamps.forEach((timestamp, i) => {
      const x = dayIndex.get(timestamp);
      if (x !== undefined && row.values[i] > 0) data.push([x, rowIndex, row.values[i]]);
    }),
  );

  const iconSize = Math.round(context.style.fontSize * 2.2);
  const hasIcons = rows.some((row) => row.icon);
  const yAxis: YAXisComponentOption = {
    type: "category",
    name: axisName,
    nameLocation: "middle",
    data: rows.map((row) => row.label),
    splitArea: { show: true },
    axisLabel: hasIcons
      ? {
          formatter: (_: string, index: number) => (rows[index]?.icon ? `{i${index}|}` : (rows[index]?.label ?? "")),
          rich: Object.fromEntries(
            rows.map((row, index) => [
              `i${index}`,
              { height: iconSize, width: iconSize, backgroundColor: { image: row.icon ?? "" } },
            ]),
          ),
        }
      : {},
  } as YAXisComponentOption;

  const series: HeatmapSeriesOption = {
    type: "heatmap",
    name: title,
    data,
    itemStyle: { borderColor: context.style.background === "transparent" ? "#fff" : context.style.background },
    emphasis: { itemStyle: { borderColor: "#333", borderWidth: 1 } },
  };

  return {
    ...baseOption(context, title),
    legend: [],
    tooltip: {
      trigger: "item",
      confine: true,
      formatter: (params) => {
        const [x, y, value] = (params as unknown as { value: [number, number, number] }).value;
        return `${formatLongDay(context, days[x])}<br/>${rows[y].label}: ${formatNumber(context, value, 0)} %`;
      },
    },
    xAxis: {
      type: "category",
      data: days.map((day) => formatDay(context, day)),
      splitArea: { show: false },
      axisLabel: { hideOverlap: true },
    },
    yAxis,
    visualMap: {
      type: "continuous",
      min: 0,
      max: 100,
      calculable: context.style.interactive,
      orient: "vertical",
      text: ["100 %", "0 %"],
      inRange: { color: HEATMAP_COLORS },
      formatter: (value) => `${formatNumber(context, value as number, 0)} %`,
    },
    series: [series],
  };
}
