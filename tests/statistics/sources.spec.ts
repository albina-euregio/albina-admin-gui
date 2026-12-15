import { expect, test } from "@playwright/test";
import { of } from "rxjs";
import { delay, finalize } from "rxjs/operators";

import type { AlbinaObservationsService } from "../../src/app/observations/observations.service";
import { bulletinRequestCount, loadBulletins } from "../../src/app/plots/statistics/sources/bulletins.source";
import {
  LoadProgress,
  progressFraction,
  type SourceProgress,
} from "../../src/app/plots/statistics/sources/load-progress";
import { loadObservations, observationRequestCount } from "../../src/app/plots/statistics/sources/observations.source";
import type { BulletinsService } from "../../src/app/providers/bulletins-service/bulletins.service";
import { bulletin } from "./utils";

test.describe("load progress", () => {
  test("reports a snapshot after every step", () => {
    const snapshots: SourceProgress[][] = [];
    const progress = new LoadProgress((snapshot) => snapshots.push(snapshot));
    const bulletins = progress.start("bulletins", 2);
    const weather = progress.start("weather", 1);
    bulletins.step();
    weather.finish();
    bulletins.step();
    bulletins.step(); // more steps than units are ignored

    expect(snapshots.map((snapshot) => snapshot.map((s) => `${s.source} ${s.done}/${s.total}`))).toEqual([
      ["bulletins 0/2"],
      ["bulletins 0/2", "weather 0/1"],
      ["bulletins 1/2", "weather 0/1"],
      ["bulletins 1/2", "weather 1/1"],
      ["bulletins 2/2", "weather 1/1"],
    ]);
  });

  test("finish completes a source, e.g. when it was cached", () => {
    const progress = new LoadProgress();
    progress.start("observations", 15).finish();
    expect(progress.snapshot()).toEqual([{ source: "observations", done: 15, total: 15 }]);
  });

  test("a source without requests still counts as one unit", () => {
    const progress = new LoadProgress();
    progress.start("blogs", 0);
    expect(progressFraction(progress.snapshot())).toBe(0);
  });

  test("the fraction weights every request equally", () => {
    expect(progressFraction([])).toBe(0);
    expect(
      progressFraction([
        { source: "bulletins", done: 30, total: 30 },
        { source: "observations", done: 0, total: 10 },
      ]),
    ).toBe(0.75);
  });
});

test.describe("loaders report their steps", () => {
  test("observations: one step per 14-day chunk, two chunks at a time", async () => {
    let running = 0;
    let maxRunning = 0;
    const requested: string[] = [];
    const service = {
      getGenericObservations: (params: { startDate: string; endDate: string }) => {
        requested.push(params.startDate);
        maxRunning = Math.max(maxRunning, ++running);
        return of({ $type: "Avalanche", eventDate: params.startDate, region: "AT-07-01" }).pipe(
          delay(5),
          finalize(() => running--),
        );
      },
    } as unknown as AlbinaObservationsService;

    expect(observationRequestCount("2026-01-01", "2026-02-15")).toBe(4);
    let steps = 0;
    const observations = await loadObservations(service, "2026-01-01", "2026-02-15", () => steps++);
    expect(steps).toBe(4);
    expect(requested).toHaveLength(4);
    expect(maxRunning).toBeLessThanOrEqual(2);
    // chunk order is kept
    expect(observations.map((o) => o.eventDate)).toEqual(requested.map((date) => Date.parse(date)));
  });

  test("bulletins: one step per day", async () => {
    const service = {
      loadBulletinsForDate: (date: Temporal.PlainDate) => of([bulletin(date.toString(), ["AT-07-01"], ["low"])]),
    } as unknown as BulletinsService;
    expect(bulletinRequestCount("2026-01-01", "2026-01-10", ["AT-07"])).toBe(10);
    expect(bulletinRequestCount("2026-01-01", "2026-01-10", [])).toBe(0);
    let steps = 0;
    const bulletins = await loadBulletins(service, "2026-01-01", "2026-01-10", ["AT-07"], "en", () => steps++);
    expect(steps).toBe(10);
    expect(bulletins).toHaveLength(10);
  });

  test("bulletins: the bulletin for a day is requested with the previous date (valid from 17:00)", async () => {
    const requested: string[] = [];
    const service = {
      loadBulletinsForDate: (date: Temporal.PlainDate) => {
        requested.push(date.toString());
        return of([]);
      },
    } as unknown as BulletinsService;
    await loadBulletins(service, "2026-01-01", "2026-01-03", ["AT-07"], "en");
    expect(requested.sort()).toEqual(["2025-12-31", "2026-01-01", "2026-01-02"]);
  });
});
