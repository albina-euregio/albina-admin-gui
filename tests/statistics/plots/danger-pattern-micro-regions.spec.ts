import { expect, test } from "@playwright/test";

import { dangerPatternMicroRegionsPlot as plot } from "../../../src/app/plots/statistics/plots/danger-pattern-micro-regions";
import { dangerPatterns } from "../../../src/app/plots/statistics/plots/danger-pattern-micro-regions/danger-pattern-micro-regions.data";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02", "AT-07-03"], ["considerable"], { patterns: ["DP2", "DP10"] }),
  bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"], { patterns: ["DP2", "DP11"] }),
  bulletin("2026-01-02", ["AT-07-01"], ["high"]),
  bulletin("2026-01-01", ["IT-32-TN-01", "IT-32-TN-02"], ["low"]),
];

test("reads DP1–DP10 from the Tyrolean custom data", () => {
  expect(dangerPatterns(bulletins[0])).toEqual([2, 10]);
  expect(dangerPatterns(bulletins[1])).toEqual([2]);
  expect(dangerPatterns(bulletins[2])).toEqual([]);
});

test("weights the patterns by micro-regions", () => {
  const result = plot.compute(data({ bulletins }), query());
  // bulletins without patterns neither count as day nor dilute the shares (Trentino, AT-07-01 on 2 January)
  expect(result.timestamps).toEqual([day("2026-01-01")]);
  // share of the 4 micro-regions with patterns: DP2 in 3 + 1, DP10 in 3
  expect(result.shares[2]).toEqual([100]);
  expect(result.shares[10]).toEqual([75]);
  expect(result.shares[1]).toEqual([0]);

  const tyrol = plot.compute(data({ bulletins }), query({ regionCodes: ["AT-07"] }));
  expect(tyrol.shares[2]).toEqual([100]);
});

test("is empty for regions without danger patterns", () => {
  const trentino = plot.compute(data({ bulletins }), query({ regionCodes: ["IT-32-TN"] }));
  expect(plot.isEmpty(trentino)).toBe(true);
});

test("is a heatmap over every day of the range, zero cells left out", () => {
  const option = optionOf(plot, data({ bulletins }), query());
  const [heatmap] = seriesOf(option);
  expect(heatmap.type).toBe("heatmap");
  expect((option.xAxis as Record<string, unknown[]>).data).toHaveLength(5);
  expect((option.yAxis as Record<string, unknown[]>).data).toEqual([
    "DP1",
    "DP2",
    "DP3",
    "DP4",
    "DP5",
    "DP6",
    "DP7",
    "DP8",
    "DP9",
    "DP10",
  ]);
  expect(heatmap.data.map(([x, y]: number[]) => [x, y])).toEqual([
    [0, 1],
    [0, 9],
  ]);
  expect(renderPlot(plot, data({ bulletins }), query())).toContain("100 %");
});
