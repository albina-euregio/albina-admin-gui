import { expect, test } from "@playwright/test";

import { dangerRatingMicroRegionsPlot } from "../../../src/app/plots/statistics/plots/danger-rating-micro-regions";
import { dangerRatingMicroRegionsBarsPlot as plot } from "../../../src/app/plots/statistics/plots/danger-rating-micro-regions-bars";
import { bulletin, data, optionOf, query, renderPlot, seriesOf } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02", "AT-07-03"], ["considerable"]),
  bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"]),
  bulletin("2026-01-02", ["AT-07-01"], ["very_high"]),
];

test("uses the same aggregation as the line variant", () => {
  for (const q of [query(), query({ regionCodes: ["IT-32-BZ"] })]) {
    expect(plot.compute(data({ bulletins }), q)).toEqual(dangerRatingMicroRegionsPlot.compute(data({ bulletins }), q));
  }
});

test("stacks the danger levels in their EAWS colours to 100 %", () => {
  const series = seriesOf(optionOf(plot, data({ bulletins }), query()));
  expect(series.map((s) => [s.type, s.stack, s.color])).toEqual([
    ["bar", "levels", "#CCFF66"],
    ["bar", "levels", "#FFFF00"],
    ["bar", "levels", "#FF9900"],
    ["bar", "levels", "#FF0000"],
    ["bar", "levels", "#000000"],
  ]);
  const firstDay = series.map((s) => s.data[0][1] as number);
  expect(firstDay.reduce((a, b) => a + b, 0)).toBe(100);
});

test("renders", () => {
  expect(renderPlot(plot, data({ bulletins }), query(), "screen")).toContain("Danger rating by micro-regions");
});
