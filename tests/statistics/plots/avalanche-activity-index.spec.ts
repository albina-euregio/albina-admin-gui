import { expect, test } from "@playwright/test";

import { avalancheActivityIndexPlot as plot } from "../../../src/app/graphics/statistics/plots/avalanche-activity-index";
import { data, day, observation, optionOf, query, renderPlot, seriesOf } from "../utils";

const observations = [
  observation("2026-01-01", { avalancheSize: 3, triggerType: "spontaneous" }),
  observation("2026-01-01", { avalancheSize: 2, triggerType: "artificial", region: "AT-07-02" }),
  observation("2026-01-01", { avalancheSize: null, triggerType: "unknown" }),
  observation("2026-01-01", { type: "SimpleObservation", avalancheSize: 5 }),
  observation("2026-01-02", { avalancheSize: 5, triggerType: "artificial" }),
];

test("weights avalanches by size (0.01, 0.1, 1, 10, 100) and stacks the trigger types", () => {
  const result = plot.compute(data({ observations }), query());
  expect(result.timestamps).toEqual([day("2026-01-01"), day("2026-01-02")]);
  expect(result.index[0]).toBeCloseTo(1.1);
  expect(result.index[1]).toBe(100);
  expect(result.triggers).toEqual({ spontaneous: [1, null], artificial: [1, 1], unknown: [1, null] });
});

test("filters by the selected micro-regions", () => {
  const result = plot.compute(data({ observations }), query({ microRegions: ["AT-07-02"] }));
  expect(result.timestamps).toEqual([day("2026-01-01")]);
  expect(result.index[0]).toBeCloseTo(0.1);
  expect(result.triggers.artificial).toEqual([1]);
});

test("is empty without avalanches", () => {
  const result = plot.compute(data({ observations: [observation("2026-01-01", { type: "Evaluation" })] }), query());
  expect(plot.isEmpty(result)).toBe(true);
});

test("draws stacked trigger bars on the right axis and the index as area on the left axis", () => {
  const series = seriesOf(optionOf(plot, data({ observations }), query()));
  expect(series.map((s) => [s.type, s.name, s.yAxisIndex, s.stack])).toEqual([
    ["bar", "Spontaneous", 1, "triggers"],
    ["bar", "Artificial", 1, "triggers"],
    ["bar", "Unknown trigger", 1, "triggers"],
    ["line", "Avalanche activity index", 0, undefined],
  ]);
  expect(renderPlot(plot, data({ observations }), query())).toContain("Avalanche activity index");
});
