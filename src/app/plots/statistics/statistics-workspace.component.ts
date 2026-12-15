import type { Feature } from "@albina-euregio/linea/listing";
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { AlbinaObservationsService } from "app/observations/observations.service";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { BlogService } from "app/providers/blog-service/blog.service";
import { RegionsService } from "app/providers/regions-service/regions.service";
import { map, startWith } from "rxjs/operators";

import { IncidentService } from "../../incidents/incident.service";
import { RegionMapService } from "../../map/region-map.service";
import type { StationPoint } from "../../map/station-layer";
import { HelpIconComponent } from "../../shared/help-icon.component";
import { PlotsService } from "../plots.service";
import { StationMapService } from "../station-map.service";
import { loadStatisticsIcons } from "./core/icons";
import type {
  DataKey,
  PlotCategory,
  PlotDefinition,
  PlotRenderContext,
  PlotStyleId,
  StatisticsData,
  StatisticsIcons,
  StatisticsQuery,
} from "./core/plot-definition";
import { plotsOfCategory } from "./core/plot-registry";
import { PLOT_STYLES } from "./core/plot-styles";
import { lastDays, season } from "./core/time-series";
import { IncidentDataService } from "./sources/incident-data.service";
import { progressFraction, type SourceProgress } from "./sources/load-progress";
import { StatisticsDataService } from "./sources/statistics-data.service";
import { StatisticsPlotComponent } from "./statistics-plot.component";

interface QuickRange {
  id: string;
  days: number | "season" | "lastSeason";
}

const MICRO_REGION_QUICK_RANGES: QuickRange[] = [
  { id: "last7", days: 7 },
  { id: "last30", days: 30 },
  { id: "last90", days: 90 },
  { id: "season", days: "season" },
  { id: "lastSeason", days: "lastSeason" },
];

const QUICK_RANGES: Record<PlotCategory, QuickRange[]> = {
  "micro-region-level": MICRO_REGION_QUICK_RANGES,
  "incident-level": MICRO_REGION_QUICK_RANGES,
  "region-level": [
    { id: "last90", days: 90 },
    { id: "last180", days: 180 },
    { id: "season", days: "season" },
    { id: "lastSeason", days: "lastSeason" },
  ],
};

const DEFAULT_PLOTS: Record<PlotCategory, string[]> = {
  "micro-region-level": ["observations"],
  "region-level": ["danger-rating-micro-regions-bars"],
  "incident-level": ["incidents-map"],
};

/** Index of the season data in the LINEA `dataURLs` of a station: week, season (winter), all. */
const SEASON_DATA_URL_INDEX = 1;

/** Used until the station listing is loaded, then selected on the map. */
const DEFAULT_STATION = {
  id: "",
  name: "Axamer Lizum",
  url: "https://wiski.tirol.gv.at/lawine/grafiken/smet/winter/AXLIZ1.smet.gz",
};

interface PlotCard {
  plot: PlotDefinition<unknown>;
  optionFor: ((styleId: PlotStyleId) => ReturnType<PlotDefinition["toOption"]>) | null;
  message: string | null;
}

/**
 * Statistics workspace of one tab: 1. select plots → 2. select date range and regions → 3. see the plots
 * → 4. export them in one of the style presets.
 */
@Component({
  selector: "app-statistics-workspace",
  imports: [FormsModule, TranslatePipe, StatisticsPlotComponent, HelpIconComponent],
  providers: [
    AlbinaObservationsService,
    BlogService,
    IncidentDataService,
    IncidentService,
    PlotsService,
    RegionMapService,
    StationMapService,
    StatisticsDataService,
  ],
  templateUrl: "./statistics-workspace.component.html",
  styleUrl: "./statistics-workspace.component.scss",
})
export class StatisticsWorkspaceComponent {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly dataService = inject(StatisticsDataService);
  private readonly graphicsService = inject(PlotsService);
  private readonly regionsService = inject(RegionsService);
  private readonly translateService = inject(TranslateService);
  protected readonly regionMapService = inject(RegionMapService);
  protected readonly stationMapService = inject(StationMapService);

  readonly category = input.required<PlotCategory>();
  /** The micro-region map is shown on the tabs whose plots are filtered by micro-regions. */
  protected readonly hasRegionMap = computed(() => this.category() !== "region-level");
  protected readonly hasStationMap = computed(() => this.category() === "micro-region-level");

  // ---- step 1: plots --------------------------------------------------------
  protected readonly plots = computed(() =>
    plotsOfCategory(this.category()).filter(
      (plot) =>
        !plot.constraints?.userRegionOnly ||
        this.authenticationService.isCurrentUserInRole("FORECASTER", "ADMIN", "SUPERADMIN"),
    ),
  );
  protected readonly selectedPlotIds = signal<string[] | null>(null);
  protected readonly selectedIds = computed(() => this.selectedPlotIds() ?? DEFAULT_PLOTS[this.category()]);
  protected readonly selectedPlots = computed(() => this.plots().filter((p) => this.selectedIds().includes(p.id)));

  // ---- step 2: data -----------------------------------------------------------
  protected readonly quickRanges = computed(() => QUICK_RANGES[this.category()]);
  protected readonly activeQuickRange = signal<string | null>(null);
  protected readonly startDate = signal("");
  protected readonly endDate = signal("");
  protected readonly datesChanged = signal(false);

  protected readonly microRegions = signal<string[]>([]);
  protected readonly regionCodes = signal<string[]>([]);
  protected readonly availableRegionCodes = this.dataService.bulletinRegionCodes();
  protected readonly fieldTrainings = signal("");
  protected readonly virtualTrainings = signal("");
  protected readonly dangerRatingReference = signal("19, 42, 37, 2.2, 0.1");
  // parsed values only change once an entry is complete, so the plots are not recomputed on every keystroke
  private readonly fieldTrainingDates = computed(() => parseDates(this.fieldTrainings()), { equal: arrayEqual });
  private readonly virtualTrainingDates = computed(() => parseDates(this.virtualTrainings()), { equal: arrayEqual });
  private readonly referenceValues = computed(() => parseNumbers(this.dangerRatingReference()), { equal: arrayEqual });

  protected readonly stations = signal<Feature[]>([]);
  protected readonly stationId = signal(DEFAULT_STATION.id);
  protected readonly precipitationOnly = signal(false);
  protected readonly station = computed(() => {
    const station = this.stations().find((s) => s.id === this.stationId());
    return station
      ? { name: station.properties.name || station.id, url: station.properties.dataURLs?.[SEASON_DATA_URL_INDEX] ?? "" }
      : DEFAULT_STATION;
  });

  protected readonly requiredData = computed(() => this.dataService.requiredData(this.selectedPlots()));
  protected readonly showTrainingInputs = computed(() => this.requiredData().has("trainings"));
  protected readonly showReferenceInput = computed(() => this.requiredData().has("reference"));
  protected readonly showIncidentOptions = computed(() => this.requiredData().has("incidents"));
  protected readonly markFatalities = signal(true);

  // ---- step 3: plots ----------------------------------------------------------
  protected readonly loading = signal(false);
  /** Finished and total requests per source of the running load. */
  protected readonly progress = signal<SourceProgress[]>([]);
  protected readonly progressPercent = computed(() => Math.round(progressFraction(this.progress()) * 100));
  /** Only shown while something is actually requested, not for cached data. */
  protected readonly showProgress = computed(
    () => this.loading() && this.progress().some((source) => source.done < source.total),
  );
  protected readonly errorMessage = signal<string | null>(null);
  /** Date range of the last load; filters are applied live on top of it. */
  private readonly loadedRange = signal<{ startDate: string; endDate: string } | null>(null);
  private readonly data = signal<StatisticsData | null>(null);
  /** Sources contained in {@link data}; a plot that requires another one waits for the running load. */
  private readonly loadedData = signal<ReadonlySet<DataKey>>(new Set());
  private readonly icons = signal<StatisticsIcons>({ dangerRating: {}, avalancheProblem: {} });
  private readonly lang = toSignal(
    this.translateService.onLangChange.pipe(
      map((event) => event.lang),
      startWith(this.translateService.getCurrentLang()),
    ),
  );
  private requestId = 0;

  private readonly mapHost = viewChild<ElementRef<HTMLElement>>("regionMapHost");
  private readonly stationMapHost = viewChild<ElementRef<HTMLElement>>("stationMapHost");

  protected readonly cards = computed<PlotCard[]>(() => {
    const data = this.data();
    const range = this.loadedRange();
    this.lang();
    return this.selectedPlots().map((plot) => {
      const unmet = this.unmetConstraint(plot);
      if (unmet) return { plot, optionFor: null, message: unmet };
      if (!data || !range || plot.requires.some((key) => !this.loadedData().has(key))) {
        return {
          plot,
          optionFor: null,
          message: this.translateService.instant(this.loading() ? "plots.label.loading" : "plots.label.loadDataFirst"),
        };
      }
      const query = this.queryFor(plot, range);
      const result = plot.compute(data, query);
      if (plot.isEmpty(result)) {
        return { plot, optionFor: null, message: this.translateService.instant("plots.label.noData") };
      }
      const icons = this.icons();
      return {
        plot,
        optionFor: (styleId: PlotStyleId) => plot.toOption(result, this.renderContext(styleId, icons), query),
        message: null,
      };
    });
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    loadStatisticsIcons().then((icons) => this.icons.set(icons));
    afterNextRender(() => {
      void this.applyQuickRange(this.quickRanges().at(-1)!, false);
      if (this.hasRegionMap()) {
        void this.initMaps();
      }
    });
    destroyRef.onDestroy(() => {
      this.regionMapService.removeMaps();
      this.stationMapService.removeMaps();
    });
  }

  protected fileName(plot: PlotDefinition<unknown>): string {
    const range = this.loadedRange();
    return [plot.id, range?.startDate, range?.endDate].filter(Boolean).join("_");
  }

  // ---- event handlers -------------------------------------------------------

  protected togglePlot(id: string, checked: boolean): void {
    const ids = this.selectedIds().filter((selected) => selected !== id);
    this.selectedPlotIds.set(checked ? [...ids, id] : ids);
    void this.refresh();
  }

  protected async applyQuickRange(range: QuickRange, load = true): Promise<void> {
    const { start, end } =
      range.days === "season" ? season() : range.days === "lastSeason" ? season(1) : lastDays(range.days);
    this.startDate.set(start);
    this.endDate.set(end);
    this.activeQuickRange.set(null);
    if (!load) return;
    await this.loadData();
    // only highlight the range once its data is loaded and the dates were not changed meanwhile
    if (!this.errorMessage() && this.startDate() === start && this.endDate() === end) {
      this.activeQuickRange.set(range.id);
    }
  }

  protected onDateChanged(which: "start" | "end", value: string): void {
    (which === "start" ? this.startDate : this.endDate).set(value);
    this.activeQuickRange.set(null);
    this.datesChanged.set(true);
  }

  protected async loadData(): Promise<void> {
    const startDate = this.startDate();
    const endDate = this.endDate();
    if (!startDate || !endDate) {
      this.errorMessage.set(this.translateService.instant("plots.error.startDateEndDateRequired"));
      return;
    }
    if (startDate > endDate) {
      this.errorMessage.set(this.translateService.instant("plots.error.startDateBeforeEndDate"));
      return;
    }
    const loaded = this.loadedRange();
    if (loaded?.startDate !== startDate || loaded?.endDate !== endDate) {
      // the data of another range must not be shown while loading
      this.data.set(null);
      this.loadedRange.set({ startDate, endDate });
    }
    this.datesChanged.set(false);
    await this.refresh();
  }

  protected toggleRegionCode(regionCode: string | null): void {
    if (regionCode === null) {
      this.regionCodes.set([]);
    } else {
      const selected = this.regionCodes();
      const next = selected.includes(regionCode)
        ? selected.filter((code) => code !== regionCode)
        : [...selected, regionCode];
      this.regionCodes.set(next.length === this.availableRegionCodes.length ? [] : next);
    }
    void this.refresh();
  }

  protected isRegionSelected(regionCode: string): boolean {
    return this.regionCodes().length === 0 || this.regionCodes().includes(regionCode);
  }

  protected clearMicroRegions(): void {
    this.regionMapService.clearSelectedRegions();
    this.microRegions.set([]);
  }

  protected togglePrecipitationOnly(): void {
    this.precipitationOnly.update((value) => !value);
    this.renderStations();
  }

  // ---- loading --------------------------------------------------------------

  /**
   * (Re)loads the data required by the selected plots for the last loaded range; cached requests are free.
   * The previous data stays visible until the new data is there, so the charts are not torn down.
   */
  private async refresh(): Promise<void> {
    const range = this.loadedRange();
    if (!range) return;
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.progress.set([]);
    try {
      const required = this.requiredData();
      const data = await this.dataService.load(required, this.baseQuery(range), (snapshot) => {
        if (requestId === this.requestId) this.progress.set(snapshot);
      });
      if (requestId === this.requestId) {
        this.data.set(data);
        // trainings and the reference are entered by the user and always there
        this.loadedData.set(new Set([...required, "trainings", "reference"]));
      }
    } catch (error) {
      console.error("Failed to load statistics data", error);
      if (requestId === this.requestId) {
        this.errorMessage.set(this.translateService.instant("plots.error.failedLoadData"));
      }
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
    }
  }

  private baseQuery(range: { startDate: string; endDate: string }): StatisticsQuery {
    return {
      ...range,
      regionCodes: this.regionCodes(),
      microRegions: this.microRegions(),
      stationUrl: this.station().url,
      stationName: this.station().name,
      fieldTrainings: this.fieldTrainingDates(),
      virtualTrainings: this.virtualTrainingDates(),
      dangerRatingReference: this.referenceValues(),
      markFatalities: this.markFatalities(),
    };
  }

  private queryFor(plot: PlotDefinition<unknown>, range: { startDate: string; endDate: string }): StatisticsQuery {
    const query = this.baseQuery(range);
    if (plot.constraints?.userRegionOnly) {
      return { ...query, regionCodes: [this.authenticationService.getActiveRegionId() ?? ""] };
    }
    return query;
  }

  private unmetConstraint(plot: PlotDefinition<unknown>): string | null {
    const [min, max] = plot.constraints?.microRegions ?? [0, Infinity];
    const count = this.microRegions().length;
    if (plot.regionFilter === "microRegions" && (count < min || count > max)) {
      return min === 1 && max === 1
        ? this.translateService.instant("plots.label.requiresOneMicroRegion")
        : this.translateService.instant("plots.label.requiresMicroRegions", { min, max });
    }
    if (plot.constraints?.userRegionOnly) {
      const region = this.authenticationService.getActiveRegionId();
      if (this.regionCodes().length && !this.regionCodes().includes(region ?? "")) {
        return this.translateService.instant("plots.label.requiresUserRegion", { region });
      }
    }
    return null;
  }

  private renderContext(styleId: PlotStyleId, icons: StatisticsIcons): PlotRenderContext {
    return {
      style: PLOT_STYLES[styleId],
      icons,
      locale: this.lang() ?? "en",
      translate: (key, params) => this.translateService.instant(key, params),
      regionName: (id) => this.regionsService.getRegionName(id),
    };
  }

  // ---- maps (micro-region-level, incident-level) ----------------------------

  private async initMaps(): Promise<void> {
    const regionHost = this.mapHost()?.nativeElement;
    const stationHost = this.stationMapHost()?.nativeElement;
    await Promise.allSettled([
      regionHost &&
        this.regionMapService.initMap(regionHost).then(() => {
          // micro-regions only filter the loaded data
          this.regionMapService.onSelectionChange(() =>
            this.microRegions.set([...new Set(this.regionMapService.getSelectedRegions())]),
          );
          requestAnimationFrame(() => this.regionMapService.resize());
        }),
      stationHost &&
        this.stationMapService.initMap(stationHost).then(async () => {
          this.stationMapService.onStationClick((id) => {
            this.stationId.set(id);
            this.renderStations();
            void this.refresh();
          });
          const stations = await this.graphicsService.loadLineaStations();
          this.stations.set(stations);
          if (!this.stationId()) {
            const fallback = stations.find(
              (station) => station.properties.dataURLs?.[SEASON_DATA_URL_INDEX] === DEFAULT_STATION.url,
            );
            if (fallback) this.stationId.set(fallback.id);
          }
          this.renderStations();
          requestAnimationFrame(() => this.stationMapService.resize());
        }),
    ]);
  }

  private renderStations(): void {
    const hasPrecipitation = (station: Feature) => Number.isFinite(station.properties?.PSUM_6?.value);
    const points: StationPoint[] = this.stations()
      .filter((station) => !this.precipitationOnly() || hasPrecipitation(station))
      .map((station) => ({
        id: station.id,
        lng: station.geometry.coordinates[0],
        lat: station.geometry.coordinates[1],
        radius: 7,
        fillColor: this.stationId() === station.id ? "#d62828" : "#1d4ed8",
        strokeColor: hasPrecipitation(station) ? "#f59e0b" : "black",
        tooltip: station.properties.name || station.id,
      }));
    this.stationMapService.setStations(points);
  }
}

/** ISO dates (`YYYY-MM-DD`); incomplete entries like `2026-01-2` are skipped while typing. */
function parseDates(value: string): string[] {
  return value
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry) && !Number.isNaN(Date.parse(entry)));
}

function parseNumbers(value: string): number[] {
  return value
    .split(/[\n,;]+/)
    .map((entry) => Number.parseFloat(entry.trim()))
    .filter((entry) => Number.isFinite(entry));
}

function arrayEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
