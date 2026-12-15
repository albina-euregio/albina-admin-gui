export const DAY_MS = 24 * 60 * 60 * 1000;

/** A daily series: `timestamps[i]` (UTC midnight, ms) belongs to `values[i]`. */
export interface DailySeries {
  timestamps: number[];
  values: number[];
}

/** Returns the UTC midnight timestamp of the given date, or `null` for invalid input. */
export function dayTimestamp(value: string | number | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  return time - (((time % DAY_MS) + DAY_MS) % DAY_MS);
}

/**
 * The local calendar day of a point in time, as UTC midnight timestamp like {@link dayTimestamp}.
 * Observations, incidents and blog posts are requested by local days, so they are counted by local days too.
 */
export function localDayTimestamp(value: string | number | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Counts entries per day. */
export function countPerDay<T>(
  items: Iterable<T>,
  date: (item: T) => string | number | Date | null | undefined,
): DailySeries {
  return sumPerDay(items, date, () => 1);
}

/** Sums a value per day. */
export function sumPerDay<T>(
  items: Iterable<T>,
  date: (item: T) => string | number | Date | null | undefined,
  value: (item: T) => number,
): DailySeries {
  const perDay = new Map<number, number>();
  for (const item of items) {
    const day = dayTimestamp(date(item));
    if (day === null) continue;
    perDay.set(day, (perDay.get(day) ?? 0) + value(item));
  }
  return fromMap(perDay);
}

export function fromMap(perDay: Map<number, number>): DailySeries {
  const timestamps = [...perDay.keys()].sort((a, b) => a - b);
  return { timestamps, values: timestamps.map((t) => perDay.get(t)!) };
}

/**
 * Aligns several daily series on the union of their timestamps; gaps become `null`.
 */
export function mergeSeries(series: readonly DailySeries[]): { timestamps: number[]; values: (number | null)[][] } {
  const timestamps = [...new Set(series.flatMap((s) => s.timestamps))].sort((a, b) => a - b);
  const values = series.map((s) => {
    const byTime = new Map(s.timestamps.map((t, i) => [t, s.values[i]]));
    return timestamps.map((t) => byTime.get(t) ?? null);
  });
  return { timestamps, values };
}

/**
 * Zips daily timestamps and values into ECharts `[x, y]` tuples, placed at noon (the middle of the day).
 *
 * With a `range`, every day of the range gets a point and days without a value get `fill`: `0` for counts,
 * `null` for levels (a gap). Otherwise a line would connect the neighbouring days that have data.
 */
export function toPoints(
  timestamps: readonly number[],
  values: readonly (number | null)[],
  range?: { startDate: string; endDate: string },
  fill: number | null = null,
): [number, number | null][] {
  if (!range) return timestamps.map((t, i) => [t + DAY_MS / 2, values[i] ?? null]);
  const byTime = new Map(timestamps.map((t, i) => [t, values[i] ?? null]));
  return isoDateRange(range.startDate, range.endDate).map((date) => {
    const t = Date.parse(`${date}T00:00:00Z`);
    return [t + DAY_MS / 2, byTime.get(t) ?? fill];
  });
}

/** Inclusive list of ISO dates (`YYYY-MM-DD`) between `start` and `end`. */
export function isoDateRange(start: string, end: string): string[] {
  let from: Temporal.PlainDate;
  let to: Temporal.PlainDate;
  try {
    from = Temporal.PlainDate.from(start);
    to = Temporal.PlainDate.from(end);
  } catch {
    return [];
  }
  const dates: string[] = [];
  for (let date = from; Temporal.PlainDate.compare(date, to) <= 0; date = date.add({ days: 1 })) {
    dates.push(date.toString());
  }
  return dates;
}

/** `YYYY-MM-DD` of a local date. */
export function toIsoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The last `days` calendar days up to and including today. */
export function lastDays(days: number, today = new Date()): { start: string; end: string } {
  const start = new Date(today);
  start.setDate(start.getDate() - days + 1);
  return { start: toIsoDate(start), end: toIsoDate(today) };
}

/** The last winter season (1 November – 31 May), cut off at today. */
export function season(seasonOffset = 0, today = new Date()): { start: string; end: string } {
  const startYear =
    today.getMonth() >= 10 ? today.getFullYear() - seasonOffset : today.getFullYear() - 1 - seasonOffset;
  const seasonEnd = `${startYear + 1}-05-31`;
  const todayIso = toIsoDate(today);
  return { start: `${startYear}-11-01`, end: todayIso < seasonEnd ? todayIso : seasonEnd };
}

/** Splits `[start, end]` into chunks of at most `days` days. */
export function chunkDateRange(start: string, end: string, days: number): { start: string; end: string }[] {
  const dates = isoDateRange(start, end);
  const chunks: { start: string; end: string }[] = [];
  for (let i = 0; i < dates.length; i += days) {
    chunks.push({ start: dates[i], end: dates[Math.min(i + days, dates.length) - 1] });
  }
  return chunks;
}

/** Runs `task` for every item with at most `limit` tasks in flight; results keep the input order. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Splits `[start, end]` at the season boundaries of the incident database (1 October), so every
 * chunk lies within one season.
 */
export function chunkBySeason(start: string, end: string): { start: string; end: string }[] {
  if (!start || !end || start > end) return [];
  const chunks: { start: string; end: string }[] = [];
  let chunkStart = start;
  while (chunkStart <= end) {
    const year = Number(chunkStart.slice(0, 4));
    const nextSeason = chunkStart.slice(5) >= "10-01" ? `${year + 1}-10-01` : `${year}-10-01`;
    const seasonEnd = Temporal.PlainDate.from(nextSeason).subtract({ days: 1 }).toString();
    chunks.push({ start: chunkStart, end: seasonEnd < end ? seasonEnd : end });
    chunkStart = nextSeason;
  }
  return chunks;
}
