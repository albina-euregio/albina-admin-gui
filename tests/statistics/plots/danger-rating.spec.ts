import { expect, test } from "@playwright/test";

import { dangerRatingPlot } from "../../../src/app/graphics/statistics/plots/danger-rating";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf, type Loose } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02"], ["high", "considerable"]),
  bulletin("2026-01-01", ["AT-07-03"], ["moderate", "low"]),
  bulletin("2026-01-02", ["AT-07-01", "AT-07-02"], ["considerable"]),
  bulletin("2026-01-03", ["AT-07-01"], ["no_snow"]),
];

test("without micro-regions it is the highest rating of all bulletins per day", () => {
  const result = dangerRatingPlot.compute(data({ bulletins }), query());
  expect(result.series).toEqual([
    { microRegion: null, daily: { timestamps: [day("2026-01-01"), day("2026-01-02")], values: [4, 3] } },
  ]);
  expect(dangerRatingPlot.isEmpty(result)).toBe(false);
});

test("with micro-regions it is one series per micro-region", () => {
  const result = dangerRatingPlot.compute(data({ bulletins }), query({ microRegions: ["AT-07-01", "AT-07-03"] }));
  expect(result.series).toEqual([
    { microRegion: "AT-07-01", daily: { timestamps: [day("2026-01-01"), day("2026-01-02")], values: [4, 3] } },
    { microRegion: "AT-07-03", daily: { timestamps: [day("2026-01-01")], values: [2] } },
  ]);
});

test("is empty without rated bulletins", () => {
  expect(dangerRatingPlot.isEmpty(dangerRatingPlot.compute(data(), query()))).toBe(true);
});

test("draws one named line per micro-region on a 1–5 danger axis", () => {
  const option = optionOf(dangerRatingPlot, data({ bulletins }), query({ microRegions: ["AT-07-01", "AT-07-03"] }));
  expect(seriesOf(option).map((s) => [s.type, s.name])).toEqual([
    ["line", "Region AT-07-01"],
    ["line", "Region AT-07-03"],
  ]);
  const yAxis = option.yAxis as Loose;
  expect(yAxis.axisLabel.customValues).toEqual([1, 2, 3, 4, 5]);
  expect(Object.keys(yAxis.axisLabel.rich)).toEqual(["l1", "l2", "l3", "l4", "l5"]);
});

test("renders with the danger rating icons", () => {
  const svg = renderPlot(dangerRatingPlot, data({ bulletins }), query());
  expect(svg).toContain("Danger rating");
  expect(svg).toContain("data:image/svg+xml");
});
