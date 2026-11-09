import { expect, test } from "@playwright/test";

import { dangerRatingMicroRegionsPlot as plot } from "../../../src/app/graphics/statistics/plots/danger-rating-micro-regions";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02", "AT-07-03"], ["considerable", "moderate"]),
  bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"]),
  bulletin("2026-01-02", ["AT-07-01"], ["high"]),
  bulletin("2026-01-03", ["AT-07-01"], ["no_rating"]),
];

test("is the share of micro-regions per highest danger rating and day", () => {
  const result = plot.compute(data({ bulletins }), query());
  expect(result.timestamps).toEqual([day("2026-01-01"), day("2026-01-02")]);
  expect(result.shares).toEqual({ 1: [25, 0], 2: [0, 0], 3: [75, 0], 4: [0, 100], 5: [0, 0] });
});

test("only counts micro-regions of the selected regions", () => {
  const result = plot.compute(data({ bulletins }), query({ regionCodes: ["AT-07"] }));
  expect(result.shares[3]).toEqual([100, 0]);
  expect(result.shares[1]).toEqual([0, 0]);
});

test("draws one line per danger level", () => {
  const option = optionOf(plot, data({ bulletins }), query());
  expect(seriesOf(option).map((s) => [s.type, s.name])).toEqual([
    ["line", "1 Low"],
    ["line", "2 Moderate"],
    ["line", "3 Considerable"],
    ["line", "4 High"],
    ["line", "5 Very high"],
  ]);
  expect((option.yAxis as Record<string, unknown>).max).toBe(100);
  expect(renderPlot(plot, data({ bulletins }), query())).toContain("Affected micro-regions");
});
