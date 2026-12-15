import { bulletinDay, bulletinsInRegions, matchesRegion } from "../../core/bulletins";
import type { StatisticsData, StatisticsQuery } from "../../core/plot-definition";
import { countPerDay, localDayTimestamp, mergeSeries } from "../../core/time-series";

export interface ProductsData {
  timestamps: number[];
  bulletins: (number | null)[];
  fieldTrainings: (number | null)[];
  virtualTrainings: (number | null)[];
  blogs: { regionCode: string; values: (number | null)[] }[];
}

/** Bulletins, trainings and blog posts per day for the selected regions. */
export function computeProducts(data: StatisticsData, query: StatisticsQuery): ProductsData {
  const blogs = data.blogs.filter((blog) => matchesRegion(blog.regionCode, query.regionCodes));
  const { timestamps, values } = mergeSeries([
    countPerDay(bulletinsInRegions(data.bulletins, query.regionCodes), bulletinDay),
    countPerDay(query.fieldTrainings, (date) => date),
    countPerDay(query.virtualTrainings, (date) => date),
    ...blogs.map((blog) => countPerDay(blog.blogItems, (item) => localDayTimestamp(item.published))),
  ]);
  const [bulletins, fieldTrainings, virtualTrainings, ...blogValues] = values;
  return {
    timestamps,
    bulletins,
    fieldTrainings,
    virtualTrainings,
    blogs: blogs.map((blog, index) => ({ regionCode: blog.regionCode, values: blogValues[index] })),
  };
}
