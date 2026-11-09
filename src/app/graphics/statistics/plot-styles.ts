import type { EChartsCoreOption } from "echarts/core";

import type { PlotStyle, PlotStyleId } from "./plot-definition";

const fontFamily = "Arial, sans-serif";

export const PLOT_STYLES: Readonly<Record<PlotStyleId, PlotStyle>> = {
  screen: {
    id: "screen",
    widthPx: null,
    heightPx: 420,
    pixelRatio: 1,
    fontFamily,
    fontSize: 12,
    lineWidth: 2,
    showTitle: true,
    legend: "top",
    background: "transparent",
  },
  pptx: {
    id: "pptx",
    widthPx: 1920,
    heightPx: 1080,
    pixelRatio: 2,
    fontFamily,
    fontSize: 24,
    lineWidth: 4,
    showTitle: true,
    legend: "bottom",
    background: "transparent",
  },
  blog: {
    id: "blog",
    widthPx: 750,
    heightPx: 422,
    pixelRatio: 2,
    fontFamily,
    fontSize: 14,
    lineWidth: 2,
    showTitle: true,
    legend: "bottom",
    background: "#ffffff",
  },
  "a4-portrait": {
    id: "a4-portrait",
    widthPx: 794,
    heightPx: 1123,
    pixelRatio: 2,
    fontFamily,
    fontSize: 16,
    lineWidth: 2,
    showTitle: true,
    legend: "bottom",
    background: "#ffffff",
  },
};

export function applyPlotStyle(option: EChartsCoreOption, style: PlotStyle): EChartsCoreOption {
  const applyLegendStyle = (legend: NonNullable<EChartsCoreOption["legend"]>[number] | undefined) =>
    style.legend === "none"
      ? { ...legend, show: false }
      : {
          ...legend,
          show: true,
          top: style.legend === "top" ? 0 : undefined,
          bottom: style.legend === "bottom" ? 0 : undefined,
        };
  return {
    ...option,
    backgroundColor: style.background,
    series: option.series?.map((series) =>
      "type" in series && series.type === "line"
        ? { ...series, lineStyle: { ...series.lineStyle, width: style.lineWidth } }
        : series,
    ),
    textStyle: {
      ...option.textStyle,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
    },
    title: style.showTitle ? option.title : undefined,
    legend: Array.isArray(option.legend) ? option.legend.map(applyLegendStyle) : applyLegendStyle(option.legend),
  };
}
