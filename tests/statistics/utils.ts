import fs from "node:fs";
import path from "node:path";

import type { EChartsOption } from "echarts";
import { BarChart, CustomChart, HeatmapChart, LineChart, MapChart, ScatterChart } from "echarts/charts";
import {
  DataZoomComponent,
  GeoComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

import type { DangerSourceVariantModel } from "../../src/app/danger-sources/models/danger-source-variant.model";
import type { Bulletin } from "../../src/app/models/CAAMLv6";
import { toDataUrl } from "../../src/app/plots/statistics/core/icons";
import type {
  MicroRegionOutlines,
  PlotDefinition,
  PlotRenderContext,
  PlotStyleId,
  StatisticsData,
  StatisticsIcons,
  StatisticsIncident,
  StatisticsObservation,
  StatisticsQuery,
} from "../../src/app/plots/statistics/core/plot-definition";
import { renderSvg } from "../../src/app/plots/statistics/core/plot-export";
import { PLOT_STYLES } from "../../src/app/plots/statistics/core/plot-styles";

/** Shared fixtures for the statistics plot specs. */

// the same ECharts modules as registered in src/main.ts
echarts.use([
  BarChart,
  CustomChart,
  DataZoomComponent,
  GeoComponent,
  GridComponent,
  HeatmapChart,
  LegendComponent,
  LineChart,
  MapChart,
  MarkAreaComponent,
  ScatterChart,
  SVGRenderer,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
]);

const root = path.resolve(__dirname, "../..");

// The specs run in Node, which may lack Temporal (src/main.ts only polyfills it in the browser).
// Loaded by path: the package exports "./global" for `import` only, but Playwright compiles the specs to CommonJS.
if (!globalThis.Temporal) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- see above
  require(path.join(root, "node_modules/temporal-polyfill/global.js"));
}

const en = JSON.parse(fs.readFileSync(path.join(root, "src/assets/i18n/en.json"), "utf8"));

/** Like `TranslateService.instant`: returns the key itself if it is missing. */
export function translate(key: string, params: Record<string, unknown> = {}): string {
  const value = key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), en);
  if (typeof value !== "string") return key;
  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => String(params[name] ?? ""));
}

const icon = (file: string) => toDataUrl(fs.readFileSync(path.join(root, "src/assets/img", file), "utf8"));

export const ICONS: StatisticsIcons = {
  dangerRating: {
    1: icon("danger_rating_low_c.svg"),
    2: icon("danger_rating_moderate_c.svg"),
    3: icon("danger_rating_considerable_c.svg"),
    4: icon("danger_rating_high_c.svg"),
    5: icon("danger_rating_very_high_c.svg"),
  },
  avalancheProblem: {
    new_snow: icon("New_snow_c.svg"),
    wind_slab: icon("Wind_slab_c.svg"),
    persistent_weak_layers: icon("Persistent_weak_layers_c.svg"),
    wet_snow: icon("Wet_snow_c.svg"),
    gliding_snow: icon("Gliding_snow_c.svg"),
    cornices: icon("Cornices_c.svg"),
    no_distinct_avalanche_problem: icon("No_distinct_avalanche_problem_c.svg"),
  },
};

export function renderContext(styleId: PlotStyleId = "screen"): PlotRenderContext {
  return {
    style: PLOT_STYLES[styleId],
    icons: ICONS,
    locale: "en",
    translate,
    regionName: (id) => `Region ${id}`,
  };
}

export const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function query(overrides: Partial<StatisticsQuery> = {}): StatisticsQuery {
  return {
    startDate: "2026-01-01",
    endDate: "2026-01-05",
    regionCodes: [],
    microRegions: [],
    stationUrl: "",
    stationName: "Test station",
    fieldTrainings: [],
    virtualTrainings: [],
    dangerRatingReference: [],
    markFatalities: true,
    ...overrides,
  };
}

export function data(overrides: Partial<StatisticsData> = {}): StatisticsData {
  return {
    bulletins: [],
    observations: [],
    dangerSourceVariants: [],
    blogs: [],
    stress: {},
    weather: null,
    microRegionOutlines: null,
    incidents: [],
    ...overrides,
  };
}

interface RatingInput {
  mainValue: string;
  lowerBound?: string;
  upperBound?: string;
  validTimePeriod?: "all_day" | "earlier" | "later";
}

/** A CAAML bulletin valid for `date` (as served by the API: dates are strings). */
export function bulletin(
  date: string,
  regions: string[],
  ratings: (string | RatingInput)[],
  extra: { problems?: string[]; patterns?: string[] } = {},
): Bulletin {
  return {
    publicationTime: `${date}T07:00:00Z`,
    validTime: { startTime: `${date}T07:00:00Z`, endTime: `${date}T16:00:00Z` },
    regions: regions.map((regionID) => ({ regionID })),
    dangerRatings: ratings.map((rating) => {
      const { mainValue, lowerBound, upperBound, validTimePeriod } =
        typeof rating === "string" ? ({ mainValue: rating } as RatingInput) : rating;
      return {
        mainValue,
        validTimePeriod,
        elevation: lowerBound || upperBound ? { lowerBound, upperBound } : undefined,
      };
    }),
    avalancheProblems: (extra.problems ?? []).map((problemType) => ({ problemType })),
    customData: extra.patterns ? { LWD_Tyrol: { dangerPatterns: extra.patterns } } : undefined,
    tendency: [],
  } as unknown as Bulletin;
}

/** An analysis variant of a danger source, valid until `date`. */
export function variant(
  date: string,
  title: string,
  matrix: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
): DangerSourceVariantModel {
  return {
    dangerSource: { title },
    regions: ["AT-07-01"],
    validUntil: `${date}T15:00:00Z`,
    dangerSourceVariantType: "analysis",
    dangerSourceVariantStatus: "active",
    eawsMatrixInformation: matrix,
    ...overrides,
  } as unknown as DangerSourceVariantModel;
}

export function observation(date: string, overrides: Partial<StatisticsObservation> = {}): StatisticsObservation {
  return {
    type: "Avalanche",
    eventDate: Date.parse(`${date}T10:00:00Z`),
    region: "AT-07-01",
    avalancheSize: null,
    triggerType: "unknown",
    ...overrides,
  };
}

let incidentCount = 0;

/** A recorded avalanche of the incident database at 10:00 UTC of `date`, by default in the middle of AT-07-01. */
export function incident(date: string, overrides: Partial<StatisticsIncident> = {}): StatisticsIncident {
  return {
    id: `incident-${++incidentCount}`,
    dateTime: Date.parse(`${date}T10:00:00Z`),
    latitude: 47.1,
    longitude: 11.1,
    location: "Test slope",
    microRegion: "AT-07-01",
    victims: 1,
    fatalities: 0,
    ...overrides,
  };
}

/** The option a plot builds for the data, as shown on screen (before the style preset is applied). */
export function optionOf<T>(plot: PlotDefinition<T>, input: StatisticsData, q: StatisticsQuery): EChartsOption {
  return plot.toOption(plot.compute(input, q), renderContext("screen"), q);
}

/** Renders a plot like the SVG export does. */
export function renderPlot<T>(
  plot: PlotDefinition<T>,
  input: StatisticsData,
  q: StatisticsQuery,
  styleId: PlotStyleId = "blog",
): string {
  const style = PLOT_STYLES[styleId];
  const option = plot.toOption(plot.compute(input, q), renderContext(styleId), q);
  return renderSvg(option, style, { width: style.widthPx ?? 1000, height: style.heightPx });
}

/** ECharts options are deeply optional unions; specs assert on them as loose records. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = Record<string, any>;

/** Series of an option as plain records, for assertions. */
export function seriesOf(option: EChartsOption): Loose[] {
  const series = option.series;
  return (Array.isArray(series) ? series : series ? [series] : []) as Loose[];
}

/** Square outlines next to each other, one per micro-region. */
export function microRegionOutlines(ids: string[]): MicroRegionOutlines {
  return {
    type: "FeatureCollection",
    features: ids.map((id, i) => {
      const [lng, lat] = [11 + i * 0.2, 47];
      return {
        type: "Feature",
        properties: { id },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [lng, lat],
              [lng + 0.2, lat],
              [lng + 0.2, lat + 0.2],
              [lng, lat + 0.2],
              [lng, lat],
            ],
          ],
        },
      };
    }),
  };
}
