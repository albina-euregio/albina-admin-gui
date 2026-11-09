import { inject, Injectable } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { DangerSourcesService } from "app/danger-sources/danger-sources.service";
import type { AlbinaLanguage } from "app/models/text.model";
import { AlbinaObservationsService } from "app/observations/observations.service";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { BlogService } from "app/providers/blog-service/blog.service";
import { BulletinsService } from "app/providers/bulletins-service/bulletins.service";
import { UserService } from "app/providers/user-service/user.service";

import type { DataKey, PlotDefinition, StatisticsData, StatisticsQuery } from "../core/plot-definition";
import { loadBlogs } from "./blogs.source";
import { loadBulletins } from "./bulletins.source";
import { loadDangerSourceVariants } from "./danger-source-variants.source";
import { loadObservations } from "./observations.source";
import { loadStress } from "./stress.source";
import { loadWeather } from "./weather.source";

export const EMPTY_STATISTICS_DATA: StatisticsData = {
  bulletins: [],
  observations: [],
  dangerSourceVariants: [],
  blogs: [],
  stress: {},
  weather: null,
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
  private readonly observationsService = inject(AlbinaObservationsService);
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

  async load(required: ReadonlySet<DataKey>, query: StatisticsQuery): Promise<StatisticsData> {
    const { startDate, endDate } = query;
    const [bulletins, observations, dangerSourceVariants, blogs, stress, weather] = await Promise.all([
      required.has("bulletins") ? this.loadBulletins(query) : EMPTY_STATISTICS_DATA.bulletins,
      required.has("observations")
        ? this.cached(["observations", startDate, endDate], () =>
            loadObservations(this.observationsService, startDate, endDate),
          )
        : EMPTY_STATISTICS_DATA.observations,
      required.has("dangerSourceVariants") ? this.loadDangerSourceVariants(query) : [],
      required.has("blogs") ? this.loadBlogs(query) : EMPTY_STATISTICS_DATA.blogs,
      required.has("stress")
        ? this.cached(["stress", startDate, endDate], () => loadStress(this.userService, startDate, endDate))
        : EMPTY_STATISTICS_DATA.stress,
      required.has("weather") && query.stationUrl
        ? this.cached(["weather", query.stationUrl, startDate, endDate], () =>
            loadWeather(query.stationUrl, startDate, endDate).catch((error) => {
              // weather is optional: the plots are still useful without it
              console.warn("Failed to load weather station data", error);
              return null;
            }),
          )
        : null,
    ]);
    return { bulletins, observations, dangerSourceVariants, blogs, stress, weather } as StatisticsData;
  }

  private loadBulletins(query: StatisticsQuery) {
    const available = this.bulletinRegionCodes();
    const regionCodes = query.regionCodes.length
      ? query.regionCodes.filter((code) => available.includes(code))
      : available;
    const lang = this.translateService.getCurrentLang() as AlbinaLanguage;
    return this.cached(["bulletins", query.startDate, query.endDate, lang, ...regionCodes], () =>
      loadBulletins(this.bulletinsService, query.startDate, query.endDate, regionCodes, lang),
    );
  }

  private loadDangerSourceVariants(query: StatisticsQuery) {
    const region = this.authenticationService.getActiveRegionId() ?? "";
    return this.cached(["dangerSourceVariants", query.startDate, query.endDate, region], () =>
      loadDangerSourceVariants(this.dangerSourcesService, query.startDate, query.endDate, region),
    );
  }

  private loadBlogs(query: StatisticsQuery) {
    const available = this.blogRegionCodes();
    const regionCodes = query.regionCodes.length
      ? query.regionCodes.filter((code) => available.includes(code))
      : available;
    return this.cached(["blogs", query.startDate, query.endDate, ...regionCodes], () =>
      loadBlogs(this.blogService, query.startDate, query.endDate, regionCodes),
    );
  }

  /** Shares pending and finished requests; failed requests are evicted so they can be retried. */
  private cached<T>(key: readonly string[], load: () => Promise<T>): Promise<T> {
    const cacheKey = key.join("|");
    let promise = this.cache.get(cacheKey) as Promise<T> | undefined;
    if (!promise) {
      promise = load();
      promise.catch(() => this.cache.delete(cacheKey));
      this.cache.set(cacheKey, promise);
    }
    return promise;
  }
}
