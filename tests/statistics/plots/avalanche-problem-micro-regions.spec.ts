import { expect, test } from "@playwright/test";

import { avalancheProblemMicroRegionsPlot as plot } from "../../../src/app/plots/statistics/plots/avalanche-problem-micro-regions";
import { bulletin, data, day, optionOf, query, renderPlot, seriesOf, type Loose } from "../utils";

const bulletins = [
  bulletin("2026-01-01", ["AT-07-01", "AT-07-02", "AT-07-03"], ["considerable"], {
    problems: ["wind_slab", "new_snow"],
  }),
  // a problem listed twice (AM/PM) counts once
  bulletin("2026-01-01", ["IT-32-BZ-01"], ["low"], { problems: ["wind_slab", "wind_slab"] }),
  bulletin("2026-01-02", ["AT-07-01"], ["high"]),
];

test("only shows problems that occur, weighted by micro-regions", () => {
  const result = plot.compute(data({ bulletins }), query());
  // days with bulletins but without problems still count (AT-07-01 on 2 January)
  expect(result.timestamps).toEqual([day("2026-01-01"), day("2026-01-02")]);
  // share of the 4 covered micro-regions: wind slab in 3 + 1, new snow in 3
  expect(result.rows.map((row) => row.problem)).toEqual(["new_snow", "wind_slab"]);
  expect(result.rows[0].shares).toEqual([75, 0]);
  expect(result.rows[1].shares).toEqual([100, 0]);
});

test("is empty without avalanche problems", () => {
  expect(plot.isEmpty(plot.compute(data({ bulletins: [bulletins[2]] }), query()))).toBe(true);
});

test("labels the rows with the avalanche problem icons", () => {
  const option = optionOf(plot, data({ bulletins }), query());
  const yAxis = option.yAxis as Loose;
  expect(yAxis.data).toEqual(["New snow", "Wind slab"]);
  expect(yAxis.axisLabel.formatter("New snow", 0)).toBe("{i0|}");
  expect(yAxis.axisLabel.rich.i1.backgroundColor.image).toMatch(/^data:image\/svg\+xml/);
  expect(seriesOf(option)[0].type).toBe("heatmap");
  expect(renderPlot(plot, data({ bulletins }), query())).toContain("data:image/svg+xml");
});
