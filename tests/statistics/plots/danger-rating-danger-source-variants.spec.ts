import { expect, test } from "@playwright/test";

import { dangerRatingDangerSourceVariantsPlot as plot } from "../../../src/app/plots/statistics/plots/danger-rating-danger-source-variants";
import { data, day, optionOf, query, renderPlot, seriesOf, variant } from "../utils";

const dangerSourceVariants = [
  variant("2026-01-01", "Wind slab", { dangerRating: "moderate", dangerRatingModificator: "plus" }),
  variant("2026-01-01", "Old snow", { dangerRating: "considerable", dangerRatingModificator: "minus" }),
  variant("2026-01-02", "Old snow", { dangerRating: "high", dangerRatingModificator: "equal" }),
  // ignored: forecast, inactive, other micro-region
  variant("2026-01-03", "Old snow", { dangerRating: "low" }, { dangerSourceVariantType: "forecast" }),
  variant("2026-01-03", "Old snow", { dangerRating: "low" }, { dangerSourceVariantStatus: "inactive" }),
  variant("2026-01-03", "Old snow", { dangerRating: "low" }, { regions: ["AT-07-02"] }),
  // dormant variants count
  variant("2026-01-03", "Gliding snow", { dangerRating: "low" }, { dangerSourceVariantStatus: "dormant" }),
];
const q = query({ microRegions: ["AT-07-01"] });

test("danger rating per danger source of active and dormant analysis variants, shifted by the modificator", () => {
  const result = plot.compute(data({ dangerSourceVariants }), q);
  expect(result.timestamps).toEqual([day("2026-01-01"), day("2026-01-02"), day("2026-01-03")]);
  expect(result.series.map((s) => s.name)).toEqual(["Gliding snow", "Old snow", "Wind slab"]);
  const [gliding, old, wind] = result.series;
  expect(gliding.values).toEqual([null, null, 1]);
  expect(old.values[0]).toBeCloseTo(2.67);
  expect(old.values.slice(1)).toEqual([4, null]);
  expect(wind.values[0]).toBeCloseTo(2.33);
  expect(wind.values.slice(1)).toEqual([null, null]);
});

test("variants without danger rating leave a gap", () => {
  const result = plot.compute(data({ dangerSourceVariants: [variant("2026-01-01", "Old snow", {})] }), q);
  expect(result.series).toEqual([{ name: "Old snow", values: [null] }]);
});

test("several variants of a danger source on one day: the highest danger rating", () => {
  const variants = [
    variant("2026-01-01", "Old snow", { dangerRating: "considerable", dangerRatingModificator: "equal" }),
    variant("2026-01-01", "Old snow", { dangerRating: "high", dangerRatingModificator: "equal" }),
    variant("2026-01-01", "Old snow", {}),
    variant("2026-01-01", "Old snow", { dangerRating: "moderate", dangerRatingModificator: "equal" }),
  ];
  const result = plot.compute(data({ dangerSourceVariants: variants }), q);
  expect(result.series).toEqual([{ name: "Old snow", values: [4] }]);
});

test("needs exactly one micro-region", () => {
  expect(plot.constraints?.microRegions).toEqual([1, 1]);
  expect(plot.isEmpty(plot.compute(data({ dangerSourceVariants }), query()))).toBe(true);
});

test("draws one line per danger source", () => {
  expect(seriesOf(optionOf(plot, data({ dangerSourceVariants }), q)).map((s) => s.name)).toEqual([
    "Gliding snow",
    "Old snow",
    "Wind slab",
  ]);
  expect(renderPlot(plot, data({ dangerSourceVariants }), q, "screen")).toContain("Danger rating of danger sources");
});
