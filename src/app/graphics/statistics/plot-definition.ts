import type { EChartsCoreOption } from "echarts/core";

export type DataKey =
  | "bulletins"
  | "observations"
  | "blogs"
  | "stress"
  | "dangerSourceVariants"
  | "station"
  | "trainings"
  | "reference";

export type PlotType = "line" | "bar" | "stacked-bar" | "heatmap" | "histogram" | "map";
export type PlotStyleId = "screen" | "pptx" | "blog" | "a4-portrait";
export const PLOT_STYLE_IDS: readonly PlotStyleId[] = ["screen", "pptx", "blog", "a4-portrait"];

export interface PlotStyle {
  id: PlotStyleId;
  widthPx: number | null;
  heightPx: number;
  pixelRatio: number;
  fontFamily: string;
  fontSize: number;
  lineWidth: number;
  showTitle: boolean;
  legend: "top" | "bottom" | "none";
  background: string;
}

export interface AxisHints {
  x: "time" | "category";
  y: "dangerRating" | "percent" | "count" | "value";
}

export type PlotContext = Record<string, unknown>;

export interface PlotQuery {
  readonly startDate: string;
  readonly endDate: string;
  readonly regionCodes?: readonly string[];
  readonly microRegions?: readonly string[];
}

export interface PlotDefinition<T extends PlotType = PlotType, TData = unknown> {
  id: string;
  category: "daily" | "season";
  kind: "chart" | "map";
  type: T;
  requires: readonly DataKey[];
  axes?: AxisHints;
  constraints?: {
    microRegions?: readonly [min: number, max: number];
    userRegionOnly?: boolean;
  };
  compute(context: PlotContext, query: PlotQuery): TData;
  customize?(option: EChartsCoreOption, data: TData, style: PlotStyle): EChartsCoreOption;
}
