import type { EChartsOption } from "echarts";

import type { PlotStyle, PlotStyleId } from "./plot-definition";

// Single quotes only: ECharts writes the family verbatim into an SVG `style` attribute.
const fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/**
 * Output presets. Sizes are CSS pixels; raster exports are multiplied by `pixelRatio`.
 * - `screen`: responsive and interactive, like LINEA
 * - `pptx`: 16:9 full slide, large fonts, transparent background
 * - `blog`: 750 px wide like the LINEA export
 * - `a4-portrait`: text width of an A4 page with 2.5 cm margins (16 cm at 96 dpi), print resolution
 */
export const PLOT_STYLES: Readonly<Record<PlotStyleId, PlotStyle>> = {
  screen: {
    id: "screen",
    widthPx: null,
    heightPx: 420,
    pixelRatio: 2,
    fontFamily,
    fontSize: 12,
    lineWidth: 2,
    showTitle: true,
    legend: "top",
    background: "transparent",
    interactive: true,
  },
  pptx: {
    id: "pptx",
    widthPx: 1920,
    heightPx: 1080,
    pixelRatio: 1,
    fontFamily,
    fontSize: 28,
    lineWidth: 4,
    showTitle: true,
    legend: "bottom",
    background: "transparent",
    interactive: false,
  },
  blog: {
    id: "blog",
    widthPx: 750,
    heightPx: 420,
    pixelRatio: 2,
    fontFamily,
    fontSize: 13,
    lineWidth: 2,
    showTitle: false,
    legend: "bottom",
    background: "#ffffff",
    interactive: false,
  },
  "a4-portrait": {
    id: "a4-portrait",
    widthPx: 605,
    heightPx: 400,
    pixelRatio: 4,
    fontFamily,
    fontSize: 12,
    lineWidth: 1.5,
    showTitle: false,
    legend: "bottom",
    background: "#ffffff",
    interactive: false,
  },
};

type AnyRecord = Record<string, unknown>;

const asArray = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
 * Applies a preset to an option produced by a plot definition: fonts, line widths, title/legend placement,
 * grid margins and (for non-screen presets) removal of interactive components.
 *
 * Tooltips are kept for interactive presets only, unless `tooltip` is set: the on-screen preview shows them
 * for every preset, the export never does.
 */
export function applyPlotStyle(
  option: EChartsOption,
  style: PlotStyle,
  { tooltip = style.interactive }: { tooltip?: boolean } = {},
): EChartsOption {
  const fontSize = style.fontSize;
  const gap = Math.round(fontSize * 0.75);
  const titles = asArray(option.title as AnyRecord | AnyRecord[]);
  const hasTitle = style.showTitle && titles.some((t) => t["text"]);
  const hasSubtitle = hasTitle && titles.some((t) => t["subtext"]);
  const titleHeight = hasTitle ? Math.round(fontSize * 1.6 + (hasSubtitle ? fontSize * 1.4 : 0)) + gap : 0;
  const legendHeight = Math.round(fontSize * 1.8);
  const showLegend = style.legend !== "none" && asArray(option.legend as AnyRecord | AnyRecord[]).length > 0;
  const visualMaps = asArray(option.visualMap as AnyRecord | AnyRecord[]);

  const styleAxis = (axis: AnyRecord): AnyRecord => ({
    ...axis,
    nameGap: axis["nameGap"] ?? Math.round(fontSize * (axis["nameLocation"] === "middle" ? 2.5 : 1)),
    nameTextStyle: { fontSize, ...(axis["nameTextStyle"] as AnyRecord) },
    axisLabel: { fontSize, ...(axis["axisLabel"] as AnyRecord) },
    axisLine: { ...(axis["axisLine"] as AnyRecord), lineStyle: { width: style.lineWidth / 2 } },
  });

  // free space around the plot area: title and legend on top/bottom, colour bar on the right
  const margins = {
    left: gap,
    right: gap + (visualMaps.length ? fontSize * 4 : 0),
    top: titleHeight + (showLegend && style.legend === "top" ? legendHeight : 0) + gap,
    bottom: gap + (showLegend && style.legend === "bottom" ? legendHeight : 0),
  };

  const styleSeries = (series: AnyRecord): AnyRecord => {
    // maps lay themselves out like a grid, keeping the aspect ratio
    if (series["type"] === "map") return { ...margins, ...series };
    if (series["type"] !== "line") return series;
    const lineStyle = (series["lineStyle"] ?? {}) as AnyRecord;
    return {
      ...series,
      symbolSize: series["symbolSize"] ?? style.lineWidth * 2,
      lineStyle: { ...lineStyle, width: ((lineStyle["width"] as number) ?? 1) * style.lineWidth },
    };
  };

  // component tooltips (e.g. `geo.tooltip`) would show up even if the global tooltip is hidden
  const withoutTooltip = (component: AnyRecord): AnyRecord =>
    tooltip || !component["tooltip"] ? component : { ...component, tooltip: { show: false } };

  return {
    ...option,
    backgroundColor: style.background,
    animation: style.interactive && option.animation !== false,
    textStyle: { ...(option.textStyle as AnyRecord), fontFamily, fontSize },
    title: hasTitle
      ? titles.map((title) => ({
          ...title,
          show: true,
          top: gap / 2,
          textStyle: { fontSize: Math.round(fontSize * 1.3), fontWeight: "bold", ...(title["textStyle"] as AnyRecord) },
          subtextStyle: { fontSize: Math.round(fontSize * 0.95), ...(title["subtextStyle"] as AnyRecord) },
        }))
      : { show: false },
    legend: showLegend
      ? asArray(option.legend as AnyRecord | AnyRecord[]).map((legend) => ({
          ...legend,
          show: true,
          top: style.legend === "top" ? titleHeight : undefined,
          bottom: style.legend === "bottom" ? gap / 2 : undefined,
          itemWidth: Math.round(fontSize * 1.8),
          itemHeight: Math.round(fontSize * 1.0),
          textStyle: { fontSize, ...(legend["textStyle"] as AnyRecord) },
          pageIconSize: Math.round(fontSize * 0.9),
        }))
      : { show: false },
    grid: asArray(option.grid as AnyRecord | AnyRecord[]).map((grid) => ({ ...margins, ...grid })),
    xAxis: asArray(option.xAxis as AnyRecord | AnyRecord[]).map(styleAxis),
    yAxis: asArray(option.yAxis as AnyRecord | AnyRecord[]).map(styleAxis),
    series: asArray(option.series as AnyRecord | AnyRecord[])
      .map(styleSeries)
      .map(withoutTooltip),
    // the geo component of maps with points lays itself out like a map series
    ...(option.geo && {
      geo: asArray(option.geo as unknown as AnyRecord | AnyRecord[])
        .map((geo) => ({ ...margins, ...geo }))
        .map(withoutTooltip) as unknown,
    }),
    visualMap: visualMaps.map((visualMap) => ({
      right: gap / 2,
      top: "middle",
      itemWidth: Math.round(fontSize * 1.2),
      itemHeight: Math.round(fontSize * 12),
      textStyle: { fontSize },
      ...visualMap,
    })),
    tooltip: tooltip ? option.tooltip : { show: false },
    dataZoom: style.interactive ? option.dataZoom : [],
  } as EChartsOption;
}
