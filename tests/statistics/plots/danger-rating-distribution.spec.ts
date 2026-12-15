import { expect, test } from "@playwright/test";

import { dangerRatingDistributionPlot as plot } from "../../../src/app/plots/statistics/plots/danger-rating-distribution";
import { bulletin, data, optionOf, query, renderPlot, seriesOf, type Loose } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02"], ["considerable", "moderate"]),
  bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"]),
  bulletin("2026-01-02", ["AT-07-01"], ["high"]),
  bulletin("2026-01-03", ["AT-07-01"], ["no_snow"]),
];

test("counts the highest rating per bulletin, compared to the default reference", () => {
  const result = plot.compute(data({ bulletins }), query());
  expect(result.total).toBe(3);
  expect(result.counts).toEqual([1, 0, 1, 1, 0]);
  expect(result.percentages.map((p) => Math.round(p * 100) / 100)).toEqual([33.33, 0, 33.33, 33.33, 0]);
  expect(result.reference).toEqual([19, 42, 37, 2.2, 0.1]);
});

test("uses the selected regions and the entered reference", () => {
  const result = plot.compute(data({ bulletins }), query({ regionCodes: ["AT-07"], dangerRatingReference: [10, 20] }));
  expect(result.counts).toEqual([0, 0, 1, 1, 0]);
  expect(result.reference).toEqual([10, 20, 0, 0, 0]);
});

test("is empty without rated bulletins", () => {
  expect(plot.isEmpty(plot.compute(data(), query()))).toBe(true);
});

test("draws the reference in grey next to the coloured distribution, N in the subtitle", () => {
  const option = optionOf(plot, data({ bulletins }), query());
  const [reference, selected] = seriesOf(option);
  expect(reference.name).toBe("Reference");
  expect(selected.data.map((d: Loose) => d.itemStyle.color)).toEqual([
    "#CCFF66",
    "#FFFF00",
    "#FF9900",
    "#FF0000",
    "#000000",
  ]);
  expect((option.title as Record<string, unknown>).subtext).toBe("N = 3");
  expect(renderPlot(plot, data({ bulletins }), query(), "screen")).toContain("N = 3");
});
