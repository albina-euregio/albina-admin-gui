import type { DangerSourceVariantModel } from "app/danger-sources/models/danger-source-variant.model";
import type { Bulletin } from "app/models/CAAMLv6";
import type { TeamStressLevels } from "app/models/stress-level.model";
import type { BlogData } from "app/providers/blog-service/blog.service";
import type { EChartsOption } from "echarts";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

import type { DailySeries } from "./time-series";

/** Data sources a plot can depend on. Each key is backed by one loader in `sources/`. */
export type DataKey =
  | "bulletins"
  | "observations"
  | "dangerSourceVariants"
  | "blogs"
  | "stress"
  | "weather"
  | "microRegionOutlines"
  | "incidents"
  | "trainings"
  | "reference";

/** Replaces the former awsstats/yearlystats split; one tab per category. */
export type PlotCategory = "micro-region-level" | "region-level" | "incident-level";

export type PlotType = "line" | "bar" | "stacked-bar" | "heatmap" | "histogram" | "map";

/**
 * How a plot reacts to the spatial selection of the workspace.
 * - `microRegions`: filtered by the micro-regions picked on the map (micro-region-level and incident-level tab)
 * - `regions`: filtered by the selected bulletin regions (region-level tab)
 * - `none`: always uses all loaded data
 */
export type RegionFilter = "microRegions" | "regions" | "none";

export type PlotStyleId = "screen" | "pptx" | "blog" | "a4-portrait";
export const PLOT_STYLE_IDS: readonly PlotStyleId[] = ["screen", "pptx", "blog", "a4-portrait"];

export interface PlotStyle {
  id: PlotStyleId;
  /** `null` means responsive (fills the container width). */
  widthPx: number | null;
  heightPx: number;
  pixelRatio: number;
  fontFamily: string;
  fontSize: number;
  lineWidth: number;
  showTitle: boolean;
  legend: "top" | "bottom" | "none";
  background: string;
  /** Tooltip and dataZoom; only useful on screen. */
  interactive: boolean;
}

/** Outlines of micro-regions (`@eaws/micro-regions`), keyed by `properties.id` (e.g. `AT-07-04-01`). */
export type MicroRegionOutlines = FeatureCollection<MultiPolygon | Polygon, { id: string }>;

/** A normalized avalanche/observation record, see `sources/observations.source.ts`. */
export interface StatisticsObservation {
  type: string | undefined;
  /** Milliseconds since epoch. */
  eventDate: number;
  region: string | undefined;
  avalancheSize: number | null;
  triggerType: "artificial" | "spontaneous" | "unknown";
}

/** A normalized incident (recorded avalanche) of the incident database, see `sources/incident-projection.ts`. */
export interface StatisticsIncident {
  id: string;
  /** Milliseconds since epoch. */
  dateTime: number;
  latitude: number;
  longitude: number;
  location: string | undefined;
  /** Micro-region of the avalanche (e.g. `AT-07-04-01`). */
  microRegion: string | undefined;
  /** People caught by the avalanche. */
  victims: number;
  fatalities: number;
}

export interface StatisticsQuery {
  readonly startDate: string;
  readonly endDate: string;
  /** Selected bulletin regions (e.g. `AT-07`); empty means all available regions. */
  readonly regionCodes: readonly string[];
  /** Selected micro-regions (e.g. `AT-07-04-01`). */
  readonly microRegions: readonly string[];
  /** SMET file of the selected weather station. */
  readonly stationUrl: string;
  readonly stationName: string;
  readonly fieldTrainings: readonly string[];
  readonly virtualTrainings: readonly string[];
  readonly dangerRatingReference: readonly number[];
  /** Highlight incidents with fatalities (incident maps). */
  readonly markFatalities: boolean;
}

/** Loaded data handed to {@link PlotDefinition.compute}; sources that were not required are empty. */
export interface StatisticsData {
  readonly bulletins: readonly Bulletin[];
  readonly observations: readonly StatisticsObservation[];
  readonly dangerSourceVariants: readonly DangerSourceVariantModel[];
  readonly blogs: readonly BlogData[];
  readonly stress: TeamStressLevels;
  readonly weather: DailySeries | null;
  readonly microRegionOutlines: MicroRegionOutlines | null;
  readonly incidents: readonly StatisticsIncident[];
}

export interface StatisticsIcons {
  /** Data URLs of the danger rating icons, index 1..5. */
  readonly dangerRating: Readonly<Record<number, string>>;
  /** Data URLs of the avalanche problem icons, keyed by problem type. */
  readonly avalancheProblem: Readonly<Record<string, string>>;
}

export interface PlotRenderContext {
  readonly style: PlotStyle;
  readonly icons: StatisticsIcons;
  readonly locale: string;
  translate(key: string, params?: Record<string, unknown>): string;
  /** Resolves a micro-region or region id to its localized name. */
  regionName(id: string): string;
}

export interface PlotDefinition<TData = unknown> {
  /** Used for the i18n keys `plots.plots.<id>.{title,description}`. */
  readonly id: string;
  readonly category: PlotCategory;
  readonly type: PlotType;
  readonly requires: readonly DataKey[];
  readonly regionFilter: RegionFilter;
  readonly constraints?: {
    /** Inclusive range of micro-regions that have to be selected. */
    readonly microRegions?: readonly [min: number, max: number];
    /** Only for forecasters of the active region; requires exactly that region to be selected. */
    readonly userRegionOnly?: boolean;
  };
  /** Pure aggregation step; no Angular, no DOM. */
  compute(data: StatisticsData, query: StatisticsQuery): TData;
  isEmpty(data: TData): boolean;
  /** Turns the aggregated data into an ECharts option; {@link applyPlotStyle} is applied afterwards. */
  toOption(data: TData, context: PlotRenderContext, query: StatisticsQuery): EChartsOption;
}

/** Helper preserving the generic `TData` while collecting heterogeneous plots in one array. */
export function definePlot<TData>(definition: PlotDefinition<TData>): PlotDefinition<TData> {
  return definition;
}
