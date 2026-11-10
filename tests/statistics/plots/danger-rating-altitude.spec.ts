import { expect, test } from "@playwright/test";

import { DAY_MS } from "../../../src/app/plots/statistics/core/time-series";
import { dangerRatingAltitudePlot } from "../../../src/app/plots/statistics/plots/danger-rating-altitude";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf } from "../utils";

const d1 = day("2026-01-01");
const d2 = day("2026-01-02");
const d3 = day("2026-01-03");
const q = query({ microRegions: ["AT-07-01"] });

const bulletins = [
  bulletin(
    "2026-01-01",
    ["AT-07-01"],
    [
      { mainValue: "high", lowerBound: "2000" },
      { mainValue: "moderate", upperBound: "treeline" },
    ],
  ),
  // a second bulletin of the same day and micro-region is ignored
  bulletin("2026-01-01", ["AT-07-01"], ["very_high"]),
  bulletin(
    "2026-01-02",
    ["AT-07-01"],
    [
      { mainValue: "considerable", validTimePeriod: "later" },
      { mainValue: "low", validTimePeriod: "earlier" },
    ],
  ),
  bulletin("2026-01-03", ["AT-07-01"], []),
  bulletin("2026-01-03", ["AT-07-02"], [{ mainValue: "high", upperBound: "4200" }]),
];

test("draws one band per rating and elevation, AM/PM as half days", () => {
  const result = dangerRatingAltitudePlot.compute(data({ bulletins }), q);
  expect(result.microRegion).toBe("AT-07-01");
  expect(result.maxElevation).toBe(3500);
  expect(result.bands).toEqual([
    { start: d1, end: d1 + DAY_MS, lower: 0, upper: 1800, level: 2 },
    { start: d1, end: d1 + DAY_MS, lower: 2000, upper: 3500, level: 4 },
    { start: d2, end: d2 + DAY_MS / 2, lower: 0, upper: 3500, level: 1 },
    { start: d2 + DAY_MS / 2, end: d2 + DAY_MS, lower: 0, upper: 3500, level: 3 },
    { start: d3, end: d3 + DAY_MS, lower: 0, upper: 3500, level: 0 },
  ]);
});

test("raises the elevation axis for bands above 3500 m", () => {
  const result = dangerRatingAltitudePlot.compute(
    data({ bulletins: [bulletin("2026-01-01", ["AT-07-01"], [{ mainValue: "low", upperBound: "4200" }])] }),
    q,
  );
  expect(result.maxElevation).toBe(4200);
});

test("needs exactly one micro-region", () => {
  expect(dangerRatingAltitudePlot.constraints?.microRegions).toEqual([1, 1]);
  expect(dangerRatingAltitudePlot.isEmpty(dangerRatingAltitudePlot.compute(data({ bulletins }), query()))).toBe(true);
});

test("has one coloured series per occurring danger level, unknown in white", () => {
  const option = optionOf(dangerRatingAltitudePlot, data({ bulletins }), q);
  expect(seriesOf(option).map((s) => [s.type, s.name, s.color])).toEqual([
    ["custom", "Unknown", "#ffffff"],
    ["custom", "1 Low", "#CCFF66"],
    ["custom", "2 Moderate", "#FFFF00"],
    ["custom", "3 Considerable", "#FF9900"],
    ["custom", "4 High", "#FF0000"],
  ]);
  expect((option.yAxis as Record<string, unknown>).max).toBe(3500);
});

test("renders the micro-region as subtitle", () => {
  const svg = renderPlot(dangerRatingAltitudePlot, data({ bulletins }), q, "screen");
  expect(svg).toContain("Danger rating by elevation");
  expect(svg).toContain("Region AT-07-01");
});
