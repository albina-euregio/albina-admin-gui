import type { EChartsOption, MapSeriesOption } from "echarts";
import * as echarts from "echarts/core";

import { baseOption, formatNumber, HEATMAP_COLORS } from "../../core/chart-helpers";
import type { MicroRegionOutlines, PlotRenderContext } from "../../core/plot-definition";
import type { ObservationsMicroRegionsData } from "./observations-micro-regions.data";

export function observationsMicroRegionsOption(
  data: ObservationsMicroRegionsData,
  context: PlotRenderContext,
): EChartsOption {
  // a colour scale needs a range, also if there are no observations at all
  const max = Math.max(1, data.max);
  const series: MapSeriesOption = {
    type: "map",
    name: context.translate("graphics.series.observations"),
    map: registerOutlines(data.outlines),
    nameProperty: "id",
    projection: WEB_MERCATOR,
    roam: context.style.interactive,
    selectedMode: false,
    showLegendSymbol: false,
    label: {
      show: true,
      fontSize: Math.round(context.style.fontSize * 0.8),
      formatter: (params) => formatNumber(context, Number(params.value) || 0, 0),
    },
    itemStyle: { borderColor: "#5c5c5c", borderWidth: context.style.lineWidth / 4 },
    emphasis: { itemStyle: { areaColor: "#f59f00" }, label: { color: "#1a1a1a" } },
    data: data.counts.map(({ id, count }) => ({
      name: id,
      value: count,
      // dark numbers on the light end of the colour scale, white ones on the dark end
      label: { color: count / max > 0.5 ? "#ffffff" : "#1a1a1a" },
    })),
  };
  return {
    ...baseOption(context, context.translate("graphics.plots.observations-micro-regions.title")),
    legend: [],
    grid: [],
    dataZoom: [],
    tooltip: {
      trigger: "item",
      confine: true,
      formatter: (params) => {
        const { name, value } = params as unknown as { name: string; value: number };
        return `${context.regionName(name)}: ${formatNumber(context, Number(value) || 0, 0)}`;
      },
    },
    visualMap: {
      type: "continuous",
      seriesIndex: 0,
      min: 0,
      max,
      calculable: context.style.interactive,
      orient: "vertical",
      text: [formatNumber(context, max, 0), "0"],
      inRange: { color: HEATMAP_COLORS },
      formatter: (value) => formatNumber(context, value as number, 0),
    },
    series: [series],
  };
}

const WEB_MERCATOR = {
  project: ([lng, lat]: number[]) => [lng, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI],
  unproject: ([x, y]: number[]) => [x, (Math.atan(Math.exp((-y * Math.PI) / 180)) * 360) / Math.PI - 90],
};

/** Registers the outlines as ECharts map, named after the contained micro-regions so differing sets do not clash. */
function registerOutlines(outlines: MicroRegionOutlines): string {
  const ids = outlines.features.map((feature) => feature.properties.id).join(",");
  const name = `observations-micro-regions-${hash(ids)}`;
  if (!echarts.getMap(name)) {
    echarts.registerMap(name, outlines as Parameters<typeof echarts.registerMap>[1]);
  }
  return name;
}

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33) ^ text.charCodeAt(i);
  return (h >>> 0).toString(36);
}
