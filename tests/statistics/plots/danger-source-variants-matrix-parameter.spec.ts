import { expect, test } from "@playwright/test";

import { matrixParameterPlots } from "../../../src/app/plots/statistics/plots/danger-source-variants-matrix-parameter";
import { data, day, optionOf, query, renderPlot, seriesOf, variant, type Loose } from "../utils";

const dangerSourceVariants = [
  variant("2026-01-01", "Wind slab", { snowpackStabilityValue: 60, frequencyValue: 40, avalancheSizeValue: 30 }),
  variant("2026-01-02", "Old snow", { snowpackStabilityValue: 85, frequencyValue: 80, avalancheSizeValue: 90 }),
  variant("2026-01-03", "Old snow", {}, { dangerSourceVariantType: "forecast" }),
];
const q = query({ microRegions: ["AT-07-01"] });
const byId = Object.fromEntries(matrixParameterPlots.map((plot) => [plot.id, plot]));
interface Result {
  timestamps: number[];
  series: { name: string; values: (number | null)[] }[];
}

test("the three parameters share one implementation", () => {
  expect(Object.keys(byId)).toEqual([
    "danger-source-variants-stability",
    "danger-source-variants-frequency",
    "danger-source-variants-avalanche-size",
  ]);
  for (const plot of matrixParameterPlots) {
    expect(plot.category, plot.id).toBe("micro-region-level");
    expect(plot.requires, plot.id).toEqual(["dangerSourceVariants"]);
    expect(plot.constraints?.microRegions, plot.id).toEqual([1, 1]);
  }
});

for (const [id, key, expected] of [
  [
    "danger-source-variants-stability",
    "snowpackStabilityValue",
    [
      [null, 85],
      [60, null],
    ],
  ],
  [
    "danger-source-variants-frequency",
    "frequencyValue",
    [
      [null, 80],
      [40, null],
    ],
  ],
  [
    "danger-source-variants-avalanche-size",
    "avalancheSizeValue",
    [
      [null, 90],
      [30, null],
    ],
  ],
] as const) {
  test(`${id} reads ${key} with gaps aligned to the time axis`, () => {
    const result = byId[id].compute(data({ dangerSourceVariants }), q) as Result;
    expect(result.timestamps).toEqual([day("2026-01-01"), day("2026-01-02")]);
    expect(result.series).toEqual([
      { name: "Old snow", values: expected[0] },
      { name: "Wind slab", values: expected[1] },
    ]);
  });
}

test("the y axis is labelled with the classes of the parameter", () => {
  const labels = (id: string) => {
    const yAxis = optionOf(byId[id], data({ dangerSourceVariants }), q).yAxis as Loose;
    return yAxis.axisLabel.customValues.map((value: number) => yAxis.axisLabel.formatter(value));
  };
  expect(labels("danger-source-variants-stability")).toEqual(["Good", "Fair", "Poor", "Very poor"]);
  expect(labels("danger-source-variants-frequency")).toEqual(["None", "Few", "Some", "Many"]);
  expect(labels("danger-source-variants-avalanche-size")).toEqual([
    "Small",
    "Medium",
    "Large",
    "Very large",
    "Extreme",
  ]);
});

test("the classes are drawn as background bands", () => {
  const [first, second] = seriesOf(
    optionOf(byId["danger-source-variants-stability"], data({ dangerSourceVariants }), q),
  );
  expect(first.markArea.data).toHaveLength(4);
  expect(second.markArea).toBeUndefined();
});

test("renders", () => {
  for (const plot of matrixParameterPlots) {
    expect(renderPlot(plot, data({ dangerSourceVariants }), q, "screen"), plot.id).toContain("Region AT-07-01");
  }
});
