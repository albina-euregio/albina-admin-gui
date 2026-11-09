import type { EChartsOption } from "echarts";

import { baseOption, formatNumber, percentAxis } from "../../core/chart-helpers";
import { DANGER_LEVELS, dangerColor, dangerRatingLabel } from "../../core/danger-rating";
import type { PlotRenderContext } from "../../core/plot-definition";
import type { DangerRatingDistributionData } from "./danger-rating-distribution.data";

export function dangerRatingDistributionOption(
  data: DangerRatingDistributionData,
  context: PlotRenderContext,
): EChartsOption {
  const percent = (value: number) => `${formatNumber(context, value, 1)} %`;
  const label = {
    show: true,
    position: "top" as const,
    formatter: ({ value }: { value: unknown }) => percent(value as number),
  };
  return {
    ...baseOption(
      context,
      context.translate("statistics.plots.danger-rating-distribution.title"),
      `N = ${formatNumber(context, data.total, 0)}`,
    ),
    dataZoom: [],
    tooltip: {
      trigger: "axis",
      confine: true,
      axisPointer: { type: "shadow" },
      valueFormatter: (v) => percent(v as number),
    },
    xAxis: { type: "category", data: DANGER_LEVELS.map((level) => dangerRatingLabel(context, level)) },
    yAxis: percentAxis(context.translate("statistics.axis.distribution"), { max: undefined }),
    series: [
      {
        type: "bar",
        name: context.translate("statistics.series.reference"),
        color: "rgba(130, 130, 130, 0.45)",
        label: { ...label, color: "#666" },
        data: data.reference,
      },
      {
        type: "bar",
        name: context.translate("statistics.series.selectedPeriod"),
        color: dangerColor(3),
        label,
        itemStyle: { borderColor: "rgba(0, 0, 0, 0.35)", borderWidth: 0.5 },
        data: data.percentages.map((value, index) => ({
          value,
          itemStyle: { color: dangerColor(index + 1) },
        })),
      },
    ],
  };
}
