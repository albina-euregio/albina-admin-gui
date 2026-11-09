import { expect, test } from "@playwright/test";

import { stressLevelPlot as plot } from "../../../src/app/graphics/statistics/plots/stress-level";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf } from "../utils";

const input = data({
  bulletins: [
    bulletin("2026-01-01", ["AT-07-01"], ["considerable"]),
    bulletin("2026-01-01", ["IT-32-BZ-01"], ["very_high"]),
    bulletin("2026-01-02", ["AT-07-01"], ["high"]),
  ],
  stress: {
    alice: [
      { date: "2026-01-01", stressLevel: 40 },
      { date: "2026-01-02", stressLevel: 50 },
    ],
    bob: [{ date: "2026-01-02", stressLevel: 70 }],
  } as never,
});
const q = query({ regionCodes: ["AT-07"] });

test("aligns the stress of every forecaster with the highest danger rating of the region", () => {
  expect(plot.compute(input, q)).toEqual({
    timestamps: [day("2026-01-01"), day("2026-01-02")],
    dangerLevel: [3, 4],
    stress: [
      [40, 50],
      [null, 70],
    ],
  });
});

test("is restricted to the region of the user", () => {
  expect(plot.constraints?.userRegionOnly).toBe(true);
  expect(plot.requires).toEqual(["bulletins", "stress"]);
});

test("forecasters stay anonymous", () => {
  const option = optionOf(plot, input, q);
  expect(seriesOf(option).map((s) => [s.name, s.yAxisIndex])).toEqual([
    ["Highest danger rating", 0],
    ["Forecaster 1", 1],
    ["Forecaster 2", 1],
  ]);
  const svg = renderPlot(plot, input, q);
  expect(svg).toContain("Forecaster 2");
  expect(svg).not.toContain("alice");
});
