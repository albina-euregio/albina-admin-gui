import { inject, Injectable } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { DangerSourcesService } from "app/danger-sources/danger-sources.service";
import type { AlbinaLanguage } from "app/models/text.model";
import { AlbinaObservationsService } from "app/observations/observations.service";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { BlogService } from "app/providers/blog-service/blog.service";
import { BulletinsService } from "app/providers/bulletins-service/bulletins.service";
import { RegionsService } from "app/providers/regions-service/regions.service";
import { UserService } from "app/providers/user-service/user.service";

import type { DataKey, PlotDefinition, StatisticsData, StatisticsQuery } from "../core/plot-definition";
import { isoDateRange } from "../core/time-series";
import { loadBlogs } from "./blogs.source";
import { bulletinRequestCount, loadBulletins } from "./bulletins.source";
import { loadDangerSourceVariants } from "./danger-source-variants.source";
import { IncidentDataService } from "./incident-data.service";
import { LoadProgress, type ProgressStep, type SourceProgress } from "./load-progress";
import { loadMicroRegionOutlines } from "./micro-region-outlines.source";
import { loadObservations, observationRequestCount } from "./observations.source";
import { loadStress } from "./stress.source";
import { loadWeather } from "./weather.source";

export const EMPTY_STATISTICS_DATA: StatisticsData = {
  bulletins: [],
  observations: [],
  dangerSourceVariants: [],
  blogs: [],
  stress: {},
  weather: null,
  microRegionOutlines: null,
  incidents: [],
};

/**
 * Loads the union of the data sources required by the selected plots. Every request is cached by its
 * parameters, so switching plots or filters does not reload data that is already there.
 *
 * Provided per statistics workspace; the cache lives as long as the tab.
 */
@Injectable()
export class StatisticsDataService {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly blogService = inject(BlogService);
  private readonly bulletinsService = inject(BulletinsService);
  private readonly dangerSourcesService = inject(DangerSourcesService);
  private readonly incidentDataService = inject(IncidentDataService);
  private readonly observationsService = inject(AlbinaObservationsService);
  private readonly regionsService = inject(RegionsService);
  private readonly translateService = inject(TranslateService);
  private readonly userService = inject(UserService);

  private readonly cache = new Map<string, Promise<unknown>>();

  /** Regions the user may load bulletins for. */
  bulletinRegionCodes(): string[] {
    return this.authenticationService.getInternalRegionsWithoutSuperRegions((r) => !!r.publishBulletins);
  }

  /** Regions the user may load blogs for. */
  blogRegionCodes(): string[] {
    return this.authenticationService.getInternalRegionsWithoutSuperRegions((r) => !!r.publishBlogs);
  }

  requiredData(plots: readonly PlotDefinition<unknown>[]): Set<DataKey> {
    return new Set(plots.flatMap((plot) => plot.requires));
  }

  /**
   * Loads the required data for the query. `onProgress` receives a snapshot of finished and total
   * requests per source whenever a request finishes; cached sources count as finished at once.
   */
  async load(
    required: ReadonlySet<DataKey>,
    query: StatisticsQuery,
    onProgress?: (snapshot: SourceProgress[]) => void,
  ): Promise<StatisticsData> {
    const progress = new LoadProgress(onProgress);
    const { startDate, endDate } = query;
    const [bulletins, observations, dangerSourceVariants, blogs, stress, weather, microRegionOutlines, incidents] =
      await Promise.all([
        required.has("bulletins") ? this.loadBulletins(query, progress) : EMPTY_STATISTICS_DATA.bulletins,
        required.has("observations")
          ? this.cached(
              ["observations", startDate, endDate],
              progress.start("observations", observationRequestCount(startDate, endDate)),
              (onStep) => loadObservations(this.observationsService, startDate, endDate, onStep),
            )
          : EMPTY_STATISTICS_DATA.observations,
        required.has("dangerSourceVariants") ? this.loadDangerSourceVariants(query, progress) : [],
        required.has("blogs") ? this.loadBlogs(query, progress) : EMPTY_STATISTICS_DATA.blogs,
        // stress levels of the team of the active region
        required.has("stress")
          ? this.cached(
              ["stress", startDate, endDate, this.authenticationService.getActiveRegionId() ?? ""],
              progress.start("stress", 1),
              () => loadStress(this.userService, startDate, endDate),
            )
          : EMPTY_STATISTICS_DATA.stress,
        required.has("weather") && query.stationUrl
          ? this.cached(["weather", query.stationUrl, startDate, endDate], progress.start("weather", 1), () =>
              loadWeather(query.stationUrl, startDate, endDate).catch((error) => {
                // weather is optional: the plots are still useful without it
                console.warn("Failed to load weather station data", error);
                return null;
              }),
            )
          : null,
        required.has("microRegionOutlines")
          ? this.cached(["microRegionOutlines"], progress.start("microRegionOutlines", 1), () =>
              loadMicroRegionOutlines(this.regionsService),
            )
          : null,
        required.has("incidents") ? this.loadIncidents(query, progress) : EMPTY_STATISTICS_DATA.incidents,
      ]);
    return {
      bulletins,
      observations,
      dangerSourceVariants,
      blogs,
      stress,
      weather,
      microRegionOutlines,
      incidents,
    } as StatisticsData;
  }

  private loadIncidents(query: StatisticsQuery, progress: LoadProgress) {
    const regionCodes = this.incidentDataService.regionCodes();
    return this.cached(
      ["incidents", query.startDate, query.endDate, ...regionCodes],
      progress.start("incidents", this.incidentDataService.requestCount(query.startDate, query.endDate, regionCodes)),
      (onStep) => this.incidentDataService.load(query.startDate, query.endDate, regionCodes, onStep),
    );
  }

  private loadBulletins(query: StatisticsQuery, progress: LoadProgress) {
    const available = this.bulletinRegionCodes();
    const regionCodes = query.regionCodes.length
      ? query.regionCodes.filter((code) => available.includes(code))
      : available;
    const lang = this.translateService.getCurrentLang() as AlbinaLanguage;
    return this.cached(
      ["bulletins", query.startDate, query.endDate, lang, ...regionCodes],
      progress.start("bulletins", bulletinRequestCount(query.startDate, query.endDate, regionCodes)),
      (onStep) => loadBulletins(this.bulletinsService, query.startDate, query.endDate, regionCodes, lang, onStep),
    );
  }

  private loadDangerSourceVariants(query: StatisticsQuery, progress: LoadProgress) {
    const region = this.authenticationService.getActiveRegionId() ?? "";
    return this.cached(
      ["dangerSourceVariants", query.startDate, query.endDate, region],
      progress.start("dangerSourceVariants", region ? isoDateRange(query.startDate, query.endDate).length : 0),
      (onStep) => loadDangerSourceVariants(this.dangerSourcesService, query.startDate, query.endDate, region, onStep),
    );
  }

  private loadBlogs(query: StatisticsQuery, progress: LoadProgress) {
    const available = this.blogRegionCodes();
    const regionCodes = query.regionCodes.length
      ? query.regionCodes.filter((code) => available.includes(code))
      : available;
    return this.cached(
      ["blogs", query.startDate, query.endDate, ...regionCodes],
      progress.start("blogs", regionCodes.length),
      (onStep) => loadBlogs(this.blogService, query.startDate, query.endDate, regionCodes, onStep),
    );
  }

  /**
   * Shares pending and finished requests; failed requests are evicted so they can be retried.
   * Only a request started here reports its single steps, a cached one finishes the progress when it settles.
   */
  private cached<T>(
    key: readonly string[],
    progress: ProgressStep,
    load: (onStep: () => void) => Promise<T>,
  ): Promise<T> {
    const cacheKey = key.join("|");
    let promise = this.cache.get(cacheKey) as Promise<T> | undefined;
    if (!promise) {
      promise = load(() => progress.step());
      promise.catch(() => this.cache.delete(cacheKey));
      this.cache.set(cacheKey, promise);
    }
    promise.then(progress.finish, progress.finish);
    return promise;
  }
}
