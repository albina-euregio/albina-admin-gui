import * as echarts from "echarts/core";

import type { MicroRegionOutlines, StatisticsData, StatisticsQuery } from "./plot-definition";

/** Web Mercator, so the ECharts maps look like the MapLibre maps of the workspace. */
export const WEB_MERCATOR = {
  project: ([lng, lat]: number[]) => [lng, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI],
  unproject: ([x, y]: number[]) => [x, (Math.atan(Math.exp((-y * Math.PI) / 180)) * 360) / Math.PI - 90],
};

/**
 * Outlines of the micro-regions selected on the map, or of all micro-regions of the map if none is selected.
 */
export function selectedOutlines(data: StatisticsData, query: StatisticsQuery): MicroRegionOutlines {
  const selected = new Set(query.microRegions);
  return {
    type: "FeatureCollection",
    features: (data.microRegionOutlines?.features ?? []).filter(
      (feature) => selected.size === 0 || selected.has(feature.properties.id),
    ),
  };
}

/**
 * Registers the outlines as ECharts map, named after the contained micro-regions so differing sets do
 * not clash. Returns the map name to use in `series-map.map` or `geo.map`.
 */
export function registerOutlines(outlines: MicroRegionOutlines, prefix = "micro-regions"): string {
  const ids = outlines.features.map((feature) => feature.properties.id).join(",");
  const name = `${prefix}-${hash(ids)}`;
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
