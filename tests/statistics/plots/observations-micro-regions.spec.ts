import { expect, test } from "@playwright/test";

import type { MicroRegionOutlines } from "../../../src/app/graphics/statistics/core/plot-definition";
import { observationsMicroRegionsPlot as plot } from "../../../src/app/graphics/statistics/plots/observations-micro-regions";
import { data, microRegionOutlines, observation, optionOf, query, renderPlot, seriesOf, type Loose } from "../utils";

const outlines: MicroRegionOutlines = microRegionOutlines(["AT-07-01", "AT-07-02", "AT-07-03"]);
const observations = [
  observation("2026-01-01"),
  observation("2026-01-02", { type: "SimpleObservation" }),
  observation("2026-01-02", { region: "AT-07-02" }),
  observation("2026-01-03", { region: "IT-32-BZ-01" }),
  observation("2026-01-03", { region: undefined }),
];

test("counts all observations per shown micro-region", () => {
  const result = plot.compute(data({ observations, microRegionOutlines: outlines }), query());
  expect(result.counts).toEqual([
    { id: "AT-07-01", count: 2 },
    { id: "AT-07-02", count: 1 },
    { id: "AT-07-03", count: 0 },
  ]);
  expect(result.max).toBe(2);
  expect(result.outlines.features).toHaveLength(3);
});

test("shows only the micro-regions selected on the map", () => {
  const result = plot.compute(
    data({ observations, microRegionOutlines: outlines }),
    query({ microRegions: ["AT-07-02", "AT-07-03"] }),
  );
  expect(result.counts).toEqual([
    { id: "AT-07-02", count: 1 },
    { id: "AT-07-03", count: 0 },
  ]);
  expect(result.outlines.features.map((f) => f.properties.id)).toEqual(["AT-07-02", "AT-07-03"]);
});

test("is empty without outlines", () => {
  expect(plot.isEmpty(plot.compute(data({ observations }), query()))).toBe(true);
});

test("colours the regions from 0 to the maximum count and labels them with the count", () => {
  const option = optionOf(plot, data({ observations, microRegionOutlines: outlines }), query());
  const visualMap = option.visualMap as Loose;
  expect([visualMap.min, visualMap.max]).toEqual([0, 2]);
  const [series] = seriesOf(option);
  expect(series.type).toBe("map");
  expect(series.nameProperty).toBe("id");
  expect(series.data.map((d: Loose) => [d.name, d.value])).toEqual([
    ["AT-07-01", 2],
    ["AT-07-02", 1],
    ["AT-07-03", 0],
  ]);
  expect(series.label.show).toBe(true);
});

test("keeps a colour range without observations", () => {
  const option = optionOf(plot, data({ microRegionOutlines: outlines }), query());
  expect((option.visualMap as Loose).max).toBe(1);
});

test("renders the polygons with their counts", () => {
  const svg = renderPlot(plot, data({ observations, microRegionOutlines: outlines }), query());
  expect(svg.match(/<path\b/g)?.length).toBeGreaterThanOrEqual(3);
  for (const count of ["2", "1", "0"]) expect(svg).toContain(`>${count}</text>`);
});
