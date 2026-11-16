import type { EChartsOption, GeoComponentOption, ScatterSeriesOption } from "echarts";

import { baseOption, formatLongDay, formatNumber } from "../../core/chart-helpers";
import { registerOutlines, WEB_MERCATOR } from "../../core/map";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import type { IncidentsMapData, IncidentsMapPoint, IncidentsMapRegion } from "./incidents-map.data";

export const AVALANCHE_COLOR = "#1c7ed6";
export const FATAL_COLOR = "#868e96";
export const REGION_COLOR = "#f1f3f5";

export function incidentsMapOption(
  data: IncidentsMapData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  const fontSize = context.style.fontSize;
  const regionById = new Map(data.regions.map((region) => [region.id, region]));
  const fatalities = data.incidents.filter((incident) => incident.fatal).length;

  const map = registerOutlines(data.outlines, "incidents-map");
  const geo: GeoComponentOption = {
    map,
    nameProperty: "id",
    projection: WEB_MERCATOR,
    roam: context.style.interactive,
    selectedMode: false,
    itemStyle: { areaColor: REGION_COLOR, borderColor: "#5c5c5c", borderWidth: context.style.lineWidth / 4 },
    label: { show: true, fontSize: Math.round(fontSize * 0.8), color: "#1a1a1a" },
    emphasis: { itemStyle: { areaColor: "#ffe8cc" }, label: { color: "#1a1a1a" } },
    // the number of incidents / people involved per micro-region
    regions: data.regions.map((region: IncidentsMapRegion) => ({
      name: region.id,
      label: { formatter: regionLabel(region) },
    })),
    tooltip: { show: true },
  };

  const pointSeries = (
    name: string,
    color: string,
    incidents: IncidentsMapPoint[],
    z: number,
  ): ScatterSeriesOption => ({
    type: "scatter",
    name,
    coordinateSystem: "geo",
    geoIndex: 0,
    color,
    z,
    itemStyle: { color, opacity: 0.9, borderColor: "#ffffff", borderWidth: context.style.lineWidth / 2 },
    emphasis: { scale: 1.3 },
    data: incidents.map((incident) => ({
      name: incident.location ?? "",
      value: [incident.longitude, incident.latitude, incident.victims],
      symbolSize: pointSize(incident.victimScale, fontSize),
      incident,
    })),
  });

  const avalanches = context.translate("plots.series.recordedAvalanches");
  const fatalAccidents = context.translate("plots.series.fatalAccidents");
  const points = query.markFatalities
    ? [
        pointSeries(
          avalanches,
          AVALANCHE_COLOR,
          data.incidents.filter((incident) => !incident.fatal),
          3,
        ),
        pointSeries(
          fatalAccidents,
          FATAL_COLOR,
          data.incidents.filter((incident) => incident.fatal),
          4,
        ),
      ]
    : [pointSeries(avalanches, AVALANCHE_COLOR, data.incidents, 3)];

  return {
    ...baseOption(
      context,
      context.translate("plots.plots.incidents-map.title"),
      context.translate("plots.plots.incidents-map.subtitle", {
        count: formatNumber(context, data.incidents.length, 0),
        fatal: formatNumber(context, fatalities, 0),
      }),
    ),
    legend: { data: points.map((series) => series.name as string) },
    grid: [],
    dataZoom: [],
    geo,
    tooltip: {
      trigger: "item",
      confine: true,
      formatter: (params) => {
        const item = params as unknown as {
          seriesType?: string;
          name: string;
          data?: { incident?: IncidentsMapPoint };
        };
        const incident = item.data?.incident;
        if (item.seriesType === "scatter" && incident) return incidentTooltip(incident, context);
        const region = regionById.get(item.name);
        if (!region) return "";
        return [
          `<b>${context.regionName(region.id)}</b>`,
          `${context.translate("plots.series.recordedAvalanches")}: ${formatNumber(context, region.incidents, 0)}`,
          `${context.translate("plots.series.victims")}: ${formatNumber(context, region.victims, 0)}`,
        ]
          .filter(Boolean)
          .join("<br>");
      },
    },
    series: points,
  };
}

/** Label of a micro-region: number of incidents / people involved. */
export function regionLabel(region: IncidentsMapRegion): string {
  return `${region.incidents} / ${region.victims}`;
}

/** Point diameter for a victim count on the scale 1–5. */
export function pointSize(victimScale: number, fontSize: number): number {
  return Math.round(fontSize * (0.6 + 0.3 * (victimScale - 1)));
}

function incidentTooltip(incident: IncidentsMapPoint, context: PlotRenderContext): string {
  return [
    `<b>${escapeHtml(incident.location ?? context.regionName(incident.microRegion ?? ""))}</b>`,
    formatLongDay(context, incident.dateTime),
    incident.microRegion ? context.regionName(incident.microRegion) : "",
    `${context.translate("plots.series.victims")}: ${formatNumber(context, incident.victims, 0)}`,
    `${context.translate("plots.series.fatalities")}: ${formatNumber(context, incident.fatalities, 0)}`,
  ]
    .filter(Boolean)
    .join("<br>");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
