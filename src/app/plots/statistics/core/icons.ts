import type { StatisticsIcons } from "./plot-definition";

const DANGER_RATING_ICON_FILES: Record<number, string> = {
  1: "danger_rating_low_c.svg",
  2: "danger_rating_moderate_c.svg",
  3: "danger_rating_considerable_c.svg",
  4: "danger_rating_high_c.svg",
  5: "danger_rating_very_high_c.svg",
};

const AVALANCHE_PROBLEM_ICON_FILES: Record<string, string> = {
  new_snow: "New_snow_c.svg",
  wind_slab: "Wind_slab_c.svg",
  persistent_weak_layers: "Persistent_weak_layers_c.svg",
  wet_snow: "Wet_snow_c.svg",
  gliding_snow: "Gliding_snow_c.svg",
  cornices: "Cornices_c.svg",
  no_distinct_avalanche_problem: "No_distinct_avalanche_problem_c.svg",
  favourable_situation: "Favourable_situation_c.svg",
};

/** Width / height of the danger rating icons. */
export const DANGER_RATING_ICON_ASPECT = 814.333 / 595.28;

let cached: Promise<StatisticsIcons> | undefined;

/**
 * Loads the icons from `src/assets/img` as data URLs, so that exported SVGs are self-contained
 * and the PNG rasterization does not depend on external resources.
 */
export function loadStatisticsIcons(baseUrl = "assets/img/"): Promise<StatisticsIcons> {
  cached ??= (async () => ({
    dangerRating: await loadAll(DANGER_RATING_ICON_FILES, baseUrl),
    avalancheProblem: await loadAll(AVALANCHE_PROBLEM_ICON_FILES, baseUrl),
  }))().catch((error) => {
    cached = undefined;
    console.warn("Failed to load statistics icons", error);
    return { dangerRating: {}, avalancheProblem: {} };
  });
  return cached;
}

async function loadAll<K extends string | number>(
  files: Record<K, string>,
  baseUrl: string,
): Promise<Record<K, string>> {
  const entries = await Promise.all(
    Object.entries<string>(files).map(async ([key, file]) => {
      const response = await fetch(baseUrl + file);
      if (!response.ok) throw new Error(`${response.status} ${file}`);
      return [key, toDataUrl(await response.text())] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<K, string>;
}

/** Adds a `viewBox` derived from `width`/`height` so the icon scales instead of being cropped. */
export function toDataUrl(svg: string): string {
  let source = svg.trim();
  const root = /<svg\b[^>]*>/.exec(source)?.[0];
  if (root && !/\bviewBox=/.test(root)) {
    const width = /\bwidth="([\d.]+)/.exec(root)?.[1];
    const height = /\bheight="([\d.]+)/.exec(root)?.[1];
    if (width && height) {
      source = source.replace(root, root.replace("<svg", `<svg viewBox="0 0 ${width} ${height}"`));
    }
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
}
