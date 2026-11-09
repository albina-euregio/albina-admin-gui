import { expect, test } from "@playwright/test";

import { productsPlot as plot } from "../../../src/app/graphics/statistics/plots/products";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf } from "../utils";

const blogItem = (published: string) => ({ id: 1, title: "", published, categories: [] });
const input = data({
  bulletins: [
    bulletin("2026-01-01", ["AT-07-01", "AT-07-02"], ["considerable"]),
    bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"]),
    bulletin("2026-01-02", ["AT-07-01"], ["high"]),
  ],
  blogs: [
    { regionCode: "AT-07", lang: "de", blogItems: [blogItem("2026-01-01T09:00:00Z")] },
    { regionCode: "IT-32-BZ", lang: "it", blogItems: [blogItem("2026-01-03T09:00:00Z")] },
  ],
});
const q = query({ regionCodes: ["AT-07"], fieldTrainings: ["2026-01-02"], virtualTrainings: ["2026-01-03"] });

test("counts bulletins, trainings and blog posts of the selected regions per day", () => {
  expect(plot.compute(input, q)).toEqual({
    timestamps: [day("2026-01-01"), day("2026-01-02"), day("2026-01-03")],
    bulletins: [1, 1, null],
    fieldTrainings: [null, 1, null],
    virtualTrainings: [null, null, 1],
    blogs: [{ regionCode: "AT-07", values: [1, null, null] }],
  });
});

test("all regions include every blog", () => {
  const result = plot.compute(input, query());
  expect(result.bulletins).toEqual([2, 1, null]);
  expect(result.blogs.map((blog) => blog.regionCode)).toEqual(["AT-07", "IT-32-BZ"]);
});

test("stacks the products and leaves out empty series", () => {
  const series = seriesOf(optionOf(plot, input, query({ regionCodes: ["AT-07"] })));
  expect(series.map((s) => [s.name, s.stack])).toEqual([
    ["Bulletins", "products"],
    ["Blogs AT-07", "products"],
  ]);
  expect(renderPlot(plot, input, q)).toContain("Field trainings");
});
