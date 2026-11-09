import type { BarSeriesOption, EChartsOption } from "echarts";

import { baseOption, timeAxis, valueAxis } from "../../core/chart-helpers";
import type { PlotRenderContext, StatisticsQuery } from "../../core/plot-definition";
import { toPoints } from "../../core/time-series";
import type { ProductsData } from "./products.data";

const BLOG_COLORS = ["#c45151", "#c47251", "#c4a051", "#a63d3d"];

export function productsOption(data: ProductsData, context: PlotRenderContext, query: StatisticsQuery): EChartsOption {
  const bar = (name: string, color: string, values: (number | null)[]): BarSeriesOption => ({
    type: "bar",
    name,
    color,
    stack: "products",
    barCategoryGap: "15%",
    data: toPoints(data.timestamps, values),
  });
  const series = [
    bar(context.translate("statistics.series.bulletins"), "#4240ca", data.bulletins),
    bar(context.translate("statistics.series.fieldTrainings"), "#2f7d3c", data.fieldTrainings),
    bar(context.translate("statistics.series.virtualTrainings"), "#64c451", data.virtualTrainings),
    ...data.blogs.map((blog, index) =>
      bar(
        `${context.translate("statistics.series.blogs")} ${blog.regionCode}`,
        BLOG_COLORS[index % BLOG_COLORS.length],
        blog.values,
      ),
    ),
  ].filter((series) => (series.data as [number, number | null][]).some(([, value]) => value));
  return {
    ...baseOption(context, context.translate("statistics.plots.products.title")),
    xAxis: timeAxis(context, query),
    yAxis: valueAxis(context.translate("statistics.axis.products"), { min: 0, minInterval: 1 }),
    series,
  };
}
