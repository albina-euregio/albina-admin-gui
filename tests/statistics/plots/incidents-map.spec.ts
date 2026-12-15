import { expect, test } from "@playwright/test";

import { incidentsMapPlot as plot } from "../../../src/app/plots/statistics/plots/incidents-map";
import {
  AVALANCHE_COLOR,
  FATAL_COLOR,
  pointSize,
  REGION_COLOR,
} from "../../../src/app/plots/statistics/plots/incidents-map/incidents-map.chart";
import { victimScale } from "../../../src/app/plots/statistics/plots/incidents-map/incidents-map.data";
import { data, incident, microRegionOutlines, optionOf, query, renderPlot, seriesOf, type Loose } from "../utils";

const outlines = microRegionOutlines(["AT-07-01", "AT-07-02", "AT-07-03"]);
const incidents = [
  incident("2026-01-03", { victims: 7, fatalities: 2 }),
  incident("2026-01-01", { victims: 0 }),
  incident("2026-01-02", { microRegion: "AT-07-02", victims: 2 }),
  incident("2026-01-02", { microRegion: "IT-32-BZ-01" }),
  incident("2026-01-02", { microRegion: undefined }),
  incident("2025-12-31"),
];
const input = data({ incidents, microRegionOutlines: outlines });

test("victim counts are put on a scale from 1 to 5", () => {
  expect([0, 1, 2, 5, 12].map(victimScale)).toEqual([1, 1, 2, 5, 5]);
  expect(pointSize(5, 12)).toBeGreaterThan(pointSize(1, 12));
});

test("shows the incidents of the period in the shown micro-regions, oldest first", () => {
  const result = plot.compute(input, query());
  expect(result.incidents.map((i) => [i.microRegion, i.victimScale, i.fatal])).toEqual([
    ["AT-07-01", 1, false],
    ["AT-07-02", 2, false],
    ["AT-07-01", 5, true],
  ]);
  expect(result.regions).toEqual([
    { id: "AT-07-01", incidents: 2, victims: 7 },
    { id: "AT-07-02", incidents: 1, victims: 2 },
    { id: "AT-07-03", incidents: 0, victims: 0 },
  ]);
});

test("is filtered by the micro-regions selected on the map", () => {
  const result = plot.compute(input, query({ microRegions: ["AT-07-02"] }));
  expect(result.outlines.features.map((f) => f.properties.id)).toEqual(["AT-07-02"]);
  expect(result.incidents.map((i) => i.microRegion)).toEqual(["AT-07-02"]);
});

test("is filtered by the period", () => {
  const result = plot.compute(input, query({ startDate: "2026-01-02", endDate: "2026-01-02" }));
  expect(result.incidents.map((i) => i.microRegion)).toEqual(["AT-07-02"]);
});

test("is empty without outlines", () => {
  expect(plot.isEmpty(plot.compute(data({ incidents }), query()))).toBe(true);
});

test("labels the micro-regions with the number of incidents / people involved", () => {
  const option = optionOf(plot, input, query());
  expect(option.visualMap).toBeUndefined();
  expect(seriesOf(option).every((s) => s.type === "scatter")).toBe(true);
  const geo = option.geo as Loose;
  expect(geo.regions.map((r: Loose) => [r.name, r.label.formatter])).toEqual([
    ["AT-07-01", "2 / 7"],
    ["AT-07-02", "1 / 2"],
    ["AT-07-03", "0 / 0"],
  ]);
});

test("marks fatal accidents in grey, optionally", () => {
  const marked = seriesOf(optionOf(plot, input, query({ markFatalities: true })));
  expect(marked.map((s) => [s.type, s.coordinateSystem, s.color, s.data.length])).toEqual([
    ["scatter", "geo", AVALANCHE_COLOR, 2],
    ["scatter", "geo", FATAL_COLOR, 1],
  ]);
  expect(marked[1].data[0].value).toEqual([11.1, 47.1, 7]);
  expect(marked[1].data[0].symbolSize).toBe(pointSize(5, 12));

  const unmarked = seriesOf(optionOf(plot, input, query({ markFatalities: false })));
  expect(unmarked.map((s) => [s.color, s.data.length])).toEqual([[AVALANCHE_COLOR, 3]]);
});

test("renders the labelled micro-regions and the points", () => {
  const svg = renderPlot(plot, input, query());
  expect(svg).toContain(`fill="${REGION_COLOR}"`);
  expect(svg).toContain(">2 / 7<");
  expect(svg).toContain(`fill="${AVALANCHE_COLOR}"`);
  expect(svg).toContain(`fill="${FATAL_COLOR}"`);
});
