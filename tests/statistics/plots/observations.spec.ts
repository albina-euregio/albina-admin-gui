import { expect, test } from "@playwright/test";

import { observationsPlot as plot } from "../../../src/app/plots/statistics/plots/observations";
import { data, day, observation, optionOf, query, renderPlot, seriesOf } from "../utils";

const observations = [
  observation("2026-01-01"),
  observation("2026-01-01", { region: "AT-07-02" }),
  observation("2026-01-01", { type: "SimpleObservation" }),
  observation("2026-01-02", { type: "Evaluation", region: "AT-07-02" }),
];
const weather = { timestamps: [day("2026-01-01"), day("2026-01-03")], values: [5, 12.5] };

test("counts observations and avalanches per day and adds the precipitation", () => {
  expect(plot.compute(data({ observations, weather }), query())).toEqual({
    timestamps: [day("2026-01-01"), day("2026-01-02"), day("2026-01-03")],
    observations: [3, 1, null],
    avalanches: [2, null, null],
    precipitation: [5, null, 12.5],
    stationName: "Test station",
  });
});

test("filters observations by the selected micro-regions, not the weather", () => {
  const result = plot.compute(data({ observations, weather }), query({ microRegions: ["AT-07-02"] }));
  expect(result.observations).toEqual([1, 1, null]);
  expect(result.avalanches).toEqual([1, null, null]);
  expect(result.precipitation).toEqual([5, null, 12.5]);
});

test("has no precipitation without weather data", () => {
  const result = plot.compute(data({ observations }), query());
  expect(result.precipitation).toBeNull();
  const option = optionOf(plot, data({ observations }), query());
  expect(seriesOf(option).map((s) => s.name)).toEqual(["Observations", "Avalanches"]);
  expect((option.yAxis as Record<string, unknown>[])[1].show).toBe(false);
});

test("draws precipitation on the right axis with the station as subtitle", () => {
  const option = optionOf(plot, data({ observations, weather }), query());
  expect(seriesOf(option).map((s) => [s.type, s.name, s.yAxisIndex])).toEqual([
    ["bar", "Observations", 0],
    ["bar", "Avalanches", 0],
    ["line", "Precipitation", 1],
  ]);
  expect(renderPlot(plot, data({ observations, weather }), query(), "screen")).toContain("Test station");
});
