import type { CustomSeriesOption, EChartsOption } from "echarts";

import { baseOption, formatLongDay, timeAxis, valueAxis } from "../../core/chart-helpers";
import { dangerColor, dangerRatingLabel, DANGER_LEVELS } from "../../core/danger-rating";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import type { DangerRatingAltitudeData } from "./danger-rating-altitude.data";

export function dangerRatingAltitudeOption(
  data: DangerRatingAltitudeData,
  context: PlotRenderContext,
  query: StatisticsQuery,
): EChartsOption {
  const levels = [0, ...DANGER_LEVELS].filter((level) => data.bands.some((band) => band.level === level));
  return {
    ...baseOption(
      context,
      context.translate("statistics.plots.danger-rating-altitude.title"),
      data.microRegion ? context.regionName(data.microRegion) : undefined,
    ),
    tooltip: {
      trigger: "item",
      confine: true,
      formatter: (params) => {
        const [start, , lower, upper, level] = (params as unknown as { value: number[] }).value;
        const label = level ? dangerRatingLabel(context, level) : context.translate("statistics.series.unknown");
        return `${formatLongDay(context, start)}<br/>${label}: ${lower}–${upper} m`;
      },
    },
    xAxis: timeAxis(context, query),
    yAxis: valueAxis(context.translate("statistics.axis.elevation"), { min: 0, max: data.maxElevation }),
    series: levels.map((level): CustomSeriesOption => ({
      type: "custom",
      name: level ? dangerRatingLabel(context, level) : context.translate("statistics.series.unknown"),
      color: level ? dangerColor(level) : "#ffffff",
      encode: { x: [0, 1], y: [2, 3] },
      data: data.bands
        .filter((band) => band.level === level)
        .map((band) => [band.start, band.end, band.lower, band.upper, band.level]),
      renderItem: (params, api) => {
        const topLeft = api.coord([api.value(0), api.value(3)]);
        const bottomRight = api.coord([api.value(1), api.value(2)]);
        const system = params.coordSys as unknown as { x: number; y: number; width: number; height: number };
        return {
          type: "rect",
          shape: {
            x: topLeft[0],
            y: topLeft[1],
            width: Math.max(1, bottomRight[0] - topLeft[0]),
            height: bottomRight[1] - topLeft[1],
          },
          clipPath: { type: "rect", shape: { ...system } },
          style: { fill: api.visual("color") as string, stroke: "rgba(0, 0, 0, 0.15)", lineWidth: 0.5 },
        };
      },
    })),
  };
}
