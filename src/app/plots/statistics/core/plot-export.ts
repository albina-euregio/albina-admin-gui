import type { EChartsOption } from "echarts";
import * as echarts from "echarts/core";

import type { PlotStyle } from "./plot-definition";
import { applyPlotStyle } from "./plot-styles";

export type ExportFormat = "svg" | "png";

/**
 * Renders the option offscreen with the SVG renderer at the preset size.
 * PNG is produced by rasterizing that SVG, so both formats look identical.
 */
export async function exportPlot(
  option: EChartsOption,
  style: PlotStyle,
  size: { width: number; height: number },
  format: ExportFormat,
): Promise<Blob> {
  const svg = renderSvg(style.showTitle ? option : { ...option, title: undefined }, style, size);
  if (format === "svg") {
    return new Blob([svg], { type: "image/svg+xml" });
  }
  return rasterize(svg, size, style.pixelRatio, style.background);
}

/**
 * Removes the series the user disabled via the legend, so they neither appear in the plot nor in its legend.
 * `selected` is the merged `legend.selected` map of the live chart (series name → visible).
 */
export function withoutDisabledSeries(option: EChartsOption, selected: Record<string, boolean>): EChartsOption {
  const isDisabled = (name: unknown) => typeof name === "string" && selected[name] === false;
  if (!Object.values(selected).includes(false) || !option.series) return option;
  const series = (Array.isArray(option.series) ? option.series : [option.series]).filter((s) => !isDisabled(s.name));
  const legend = Array.isArray(option.legend)
    ? option.legend.map(withoutDisabledLegendData)
    : option.legend && withoutDisabledLegendData(option.legend);
  return { ...option, series, legend };

  function withoutDisabledLegendData<T extends { data?: unknown[] }>(legend: T): T {
    if (!legend.data) return legend;
    return {
      ...legend,
      data: legend.data.filter(
        (item) => !isDisabled(typeof item === "object" && item !== null ? (item as { name?: unknown }).name : item),
      ),
    };
  }
}

/** Merged `legend.selected` map of a rendered chart. */
export function legendSelection(chart: { getOption(): unknown }): Record<string, boolean> {
  const legends = (chart.getOption() as { legend?: { selected?: Record<string, boolean> }[] }).legend ?? [];
  return Object.assign({}, ...legends.map((legend) => legend.selected ?? {}));
}

export function renderSvg(option: EChartsOption, style: PlotStyle, size: { width: number; height: number }): string {
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width: size.width, height: size.height });
  try {
    chart.setOption(applyPlotStyle({ ...option, animation: false }, { ...style, interactive: false }));
    return chart.renderToSVGString();
  } finally {
    chart.dispose();
  }
}

async function rasterize(
  svg: string,
  size: { width: number; height: number },
  pixelRatio: number,
  background: string,
): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image(size.width, size.height);
    image.src = url;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(size.width * pixelRatio);
    canvas.height = Math.round(size.height * pixelRatio);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");
    context.scale(pixelRatio, pixelRatio);
    if (background && background !== "transparent") {
      context.fillStyle = background;
      context.fillRect(0, 0, size.width, size.height);
    }
    context.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function copyBlobToClipboard(blob: Blob): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}
