import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { PLOT_STYLE_IDS, type PlotDefinition } from "../../src/app/plots/statistics/core/plot-definition";
import { renderSvg } from "../../src/app/plots/statistics/core/plot-export";
import { plotsOfCategory, STATISTICS_PLOTS } from "../../src/app/plots/statistics/core/plot-registry";
import { PLOT_STYLES } from "../../src/app/plots/statistics/core/plot-styles";
import {
  bulletin,
  data,
  day,
  incident,
  microRegionOutlines,
  observation,
  query,
  renderContext,
  translate,
  variant,
} from "./utils";

/**
 * Renders every registered plot in every style preset with the ECharts SSR SVG renderer, as the
 * export does, and checks the output: valid attributes, translated texts and embedded icons.
 */

const dates = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"];
const ratings = ["low", "moderate", "considerable", "high", "very_high"];

const fixture = data({
  bulletins: dates.flatMap((date, i) => [
    bulletin(
      date,
      ["AT-07-01", "AT-07-02"],
      [
        { mainValue: ratings[(i + 2) % 5], lowerBound: "2000" },
        { mainValue: ratings[(i + 1) % 5], upperBound: "2000" },
      ],
      { problems: ["wind_slab", "persistent_weak_layers"], patterns: [`DP${i + 1}`, "DP6"] },
    ),
    bulletin(date, ["IT-32-BZ-01"], [ratings[i % 5]], { problems: ["new_snow"], patterns: ["DP2"] }),
  ]),
  observations: dates.flatMap((date, i) =>
    Array.from({ length: i + 1 }, (_, j) =>
      observation(date, {
        avalancheSize: (j % 4) + 1,
        triggerType: (["spontaneous", "artificial", "unknown"] as const)[j % 3],
      }),
    ),
  ),
  dangerSourceVariants: dates.flatMap((date, i) =>
    ["Old snow", "Wind slab"].map((title, j) =>
      variant(date, title, {
        dangerRating: ratings[(i + j) % 4],
        dangerRatingModificator: "plus",
        snowpackStabilityValue: 20 + 10 * i,
        frequencyValue: 30 + 10 * j,
        avalancheSizeValue: 50 + 5 * i,
      }),
    ),
  ),
  blogs: [
    {
      regionCode: "AT-07",
      lang: "de",
      blogItems: [{ id: 1, title: "", published: "2026-01-02T10:00:00Z", categories: [] }],
    },
  ],
  stress: { alice: dates.map((date, i) => ({ date, stressLevel: 30 + 10 * i })) } as never,
  weather: { timestamps: dates.map(day), values: [0, 4, 12, 3, 0] },
  microRegionOutlines: microRegionOutlines(["AT-07-01", "AT-07-02"]),
  incidents: [
    incident("2026-01-02", { victims: 3, fatalities: 1 }),
    incident("2026-01-04", { microRegion: "AT-07-02", latitude: 47.1, longitude: 11.3 }),
  ],
});

function queryFor(plot: PlotDefinition<unknown>) {
  const [min] = plot.constraints?.microRegions ?? [0];
  return query({
    microRegions: min > 0 ? ["AT-07-01"] : [],
    fieldTrainings: ["2026-01-03"],
    virtualTrainings: ["2026-01-04"],
  });
}

test("every plot is registered once and belongs to one tab", () => {
  const ids = STATISTICS_PLOTS.map((plot) => plot.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(
    plotsOfCategory("micro-region-level").length +
      plotsOfCategory("region-level").length +
      plotsOfCategory("incident-level").length,
  ).toBe(ids.length);
  expect(ids).toHaveLength(17);
});

test("every plot folder has its own spec in tests/statistics/plots", () => {
  const plotsDir = path.resolve(__dirname, "../../src/app/plots/statistics/plots");
  const folders = fs.readdirSync(plotsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  expect(folders.length).toBeGreaterThan(0);
  for (const folder of folders) {
    const spec = path.resolve(__dirname, "plots", `${folder.name}.spec.ts`);
    expect(fs.existsSync(spec), `missing tests/statistics/plots/${folder.name}.spec.ts`).toBe(true);
  }
});

test("every plot has a translated title and description", () => {
  for (const plot of STATISTICS_PLOTS) {
    for (const key of ["title", "description"]) {
      const i18nKey = `plots.plots.${plot.id}.${key}`;
      expect(translate(i18nKey), i18nKey).not.toBe(i18nKey);
    }
  }
});

for (const plot of STATISTICS_PLOTS) {
  test.describe(plot.id, () => {
    const q = queryFor(plot);
    const result = plot.compute(fixture, q);

    test("has data with the fixture", () => {
      expect(plot.isEmpty(result)).toBe(false);
    });

    for (const styleId of PLOT_STYLE_IDS) {
      test(`renders as ${styleId}`, () => {
        const style = PLOT_STYLES[styleId];
        const size = { width: style.widthPx ?? 1000, height: style.heightPx };
        const svg = renderSvg(plot.toOption(result, renderContext(styleId), q), style, size);

        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg).toContain(`width="${size.width}" height="${size.height}"`);
        // every tag consists of well-formed attributes only (e.g. no double quotes inside font-family)
        for (const tag of svg.match(/<[a-zA-Z][^>]*>/g) ?? []) {
          const rest = tag.replace(/^<[\w:-]+/, "").replace(/\s+[\w:-]+="[^"]*"/g, "");
          expect(rest.trim(), tag.slice(0, 200)).toMatch(/^\/?>$/);
        }
        // all texts are translated
        expect(svg).not.toMatch(/\bplots\.[a-zA-Z]/);
        if (style.showTitle) {
          expect(svg).toContain(escapeXml(translate(`plots.plots.${plot.id}.title`)));
        }
        // at least some data is drawn
        expect(svg).toMatch(/<(path|rect)\b/);
      });
    }
  });
}

test("icons are embedded into the exported SVG", () => {
  for (const id of ["danger-rating", "avalanche-problem-micro-regions", "stress-level"]) {
    const plot = STATISTICS_PLOTS.find((p) => p.id === id)!;
    const q = queryFor(plot);
    const style = PLOT_STYLES.blog;
    const svg = renderSvg(plot.toOption(plot.compute(fixture, q), renderContext("blog"), q), style, {
      width: style.widthPx!,
      height: style.heightPx,
    });
    expect(svg, id).toContain("data:image/svg+xml");
  }
});

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
