import type { EChartsOption, XAXisComponentOption, YAXisComponentOption } from "echarts";

import type { PlotRenderContext } from "./plot-definition";
import { DAY_MS } from "./time-series";

/** Categorical palette used for series without a semantic colour (micro-regions, variants, people). */
export const SERIES_COLORS = [
  "#3b5bdb",
  "#e8590c",
  "#2f9e44",
  "#ae3ec9",
  "#1098ad",
  "#c2255c",
  "#5c940d",
  "#f59f00",
] as const;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

/** Single-hue ramp used by the heatmaps (0 % → 100 %). */
export const HEATMAP_COLORS = ["#eef0ff", "#9d8cf5", "#4108e6"];

export function formatDay(context: PlotRenderContext, timestamp: number): string {
  return new Intl.DateTimeFormat(context.locale, { day: "2-digit", month: "short", timeZone: "UTC" }).format(timestamp);
}

export function formatLongDay(context: PlotRenderContext, timestamp: number): string {
  return new Intl.DateTimeFormat(context.locale, { dateStyle: "medium", timeZone: "UTC" }).format(timestamp);
}

export function formatNumber(context: PlotRenderContext, value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat(context.locale, { maximumFractionDigits }).format(value);
}

/**
 * Common skeleton of every chart: title, legend, axis tooltip, zoom and a grid that contains its labels.
 * Positions are finalized by `applyPlotStyle`.
 */
export function baseOption(context: PlotRenderContext, title: string, subtitle?: string): EChartsOption {
  return {
    title: { text: title, subtext: subtitle, left: "center" },
    legend: { type: "scroll" },
    tooltip: { trigger: "axis", confine: true },
    grid: { outerBoundsMode: "same", outerBoundsContain: "all" },
    dataZoom: [{ type: "inside", xAxisIndex: 0, filterMode: "none" }],
    animation: context.style.interactive,
    // Daily data is keyed by UTC midnight; ticks have to be placed in UTC too.
    useUTC: true,
  };
}

/** Time axis from the start of the first to the end of the last queried day (daily values sit at noon). */
export function timeAxis(
  context: PlotRenderContext,
  range?: { startDate: string; endDate: string },
  overrides: XAXisComponentOption = {},
): XAXisComponentOption {
  const min = range ? Date.parse(`${range.startDate}T00:00:00Z`) : undefined;
  const max = range ? Date.parse(`${range.endDate}T00:00:00Z`) + DAY_MS : undefined;
  return {
    type: "time",
    min,
    max,
    minInterval: DAY_MS,
    axisLabel: { formatter: (value: number) => formatDay(context, value), hideOverlap: true },
    splitLine: { show: false },
    ...overrides,
  } as XAXisComponentOption;
}

export function valueAxis(name: string, overrides: YAXisComponentOption = {}): YAXisComponentOption {
  return { type: "value", name, nameLocation: "middle", ...overrides } as YAXisComponentOption;
}

export function percentAxis(name: string, overrides: YAXisComponentOption = {}): YAXisComponentOption {
  return valueAxis(name, { min: 0, max: 100, axisLabel: { formatter: "{value} %" }, ...overrides });
}
