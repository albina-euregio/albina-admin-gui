import { expect, test } from "@playwright/test";

import { formatDangerLevel } from "../../src/app/plots/statistics/core/danger-rating";
import { toDataUrl } from "../../src/app/plots/statistics/core/icons";
import { applyPlotStyle, PLOT_STYLES } from "../../src/app/plots/statistics/core/plot-styles";
import {
  chunkBySeason,
  chunkDateRange,
  dayTimestamp,
  mapWithConcurrency,
  mergeSeries,
  season,
  localDayTimestamp,
  toPoints,
} from "../../src/app/plots/statistics/core/time-series";
import { toStatisticsIncident } from "../../src/app/plots/statistics/sources/incident-projection";
import { toStatisticsObservation } from "../../src/app/plots/statistics/sources/observation-projection";
import { day, type Loose } from "./utils";

test.describe("time series helpers", () => {
  test("dayTimestamp is the UTC midnight of the date", () => {
    expect(dayTimestamp("2026-01-05T16:00:00Z")).toBe(day("2026-01-05"));
    expect(dayTimestamp(new Date("2026-01-05T23:30:00+01:00"))).toBe(day("2026-01-05"));
    expect(dayTimestamp(undefined)).toBeNull();
    expect(dayTimestamp("not a date")).toBeNull();
  });

  test("mergeSeries aligns series on the union of their days", () => {
    expect(
      mergeSeries([
        { timestamps: [3, 1], values: [30, 10] },
        { timestamps: [2], values: [20] },
      ]),
    ).toEqual({
      timestamps: [1, 2, 3],
      values: [
        [10, null, 30],
        [null, 20, null],
      ],
    });
  });

  test("toPoints places daily values at noon", () => {
    expect(toPoints([day("2026-01-01")], [4])).toEqual([[Date.parse("2026-01-01T12:00:00Z"), 4]]);
  });

  test("localDayTimestamp is the UTC midnight of the local calendar day", () => {
    expect(localDayTimestamp(new Date(2026, 0, 1, 0, 30).getTime())).toBe(Date.UTC(2026, 0, 1));
    expect(localDayTimestamp(new Date(2026, 0, 1, 23, 30).toISOString())).toBe(Date.UTC(2026, 0, 1));
    expect(localDayTimestamp("")).toBeNull();
  });

  test("toPoints fills every day of the range", () => {
    const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
    const range = { startDate: "2026-01-01", endDate: "2026-01-03" };
    expect(toPoints([day("2026-01-01"), day("2026-01-03")], [4, 2], range, 0)).toEqual([
      [noon("2026-01-01"), 4],
      [noon("2026-01-02"), 0],
      [noon("2026-01-03"), 2],
    ]);
    expect(toPoints([day("2026-01-02")], [3], range)).toEqual([
      [noon("2026-01-01"), null],
      [noon("2026-01-02"), 3],
      [noon("2026-01-03"), null],
    ]);
  });

  test("currentSeason runs from 1 November to today, at most to 31 May", () => {
    expect(season(0, new Date(2026, 10, 15))).toEqual({ start: "2026-11-01", end: "2026-11-15" });
    expect(season(0, new Date(2027, 2, 3))).toEqual({ start: "2026-11-01", end: "2027-03-03" });
    expect(season(0, new Date(2027, 6, 20))).toEqual({ start: "2026-11-01", end: "2027-05-31" });
    expect(season(1, new Date(2028, 6, 20))).toEqual({ start: "2026-11-01", end: "2027-05-31" });
  });

  test("chunkDateRange splits a range in chunks of at most n days", () => {
    expect(chunkDateRange("2026-01-01", "2026-01-30", 14)).toEqual([
      { start: "2026-01-01", end: "2026-01-14" },
      { start: "2026-01-15", end: "2026-01-28" },
      { start: "2026-01-29", end: "2026-01-30" },
    ]);
  });

  test("mapWithConcurrency keeps the order and the limit", async () => {
    let running = 0;
    let maxRunning = 0;
    const result = await mapWithConcurrency([5, 1, 4, 2, 3], 2, async (n) => {
      maxRunning = Math.max(maxRunning, ++running);
      await new Promise((resolve) => setTimeout(resolve, n));
      running--;
      return n * 10;
    });
    expect(result).toEqual([50, 10, 40, 20, 30]);
    expect(maxRunning).toBe(2);
  });
});

test.describe("danger rating helpers", () => {
  test("formatDangerLevel shows the modificator as + and -", () => {
    expect(formatDangerLevel(3)).toBe("3");
    expect(formatDangerLevel(3.33)).toBe("3+");
    expect(formatDangerLevel(2.67)).toBe("3-");
    expect(formatDangerLevel(null)).toBe("–");
  });

  test("icons get a viewBox so they scale instead of being cropped", () => {
    const url = toDataUrl('<svg xmlns="http://www.w3.org/2000/svg" width="814.333" height="595.28"><g/></svg>');
    expect(decodeURIComponent(url)).toContain('viewBox="0 0 814.333 595.28"');
    const existing = toDataUrl('<svg viewBox="0 0 1 1" width="2" height="2"></svg>');
    expect(decodeURIComponent(existing).match(/viewBox/g)).toHaveLength(1);
  });
});

test.describe("observation projection", () => {
  test("reads size and trigger of the different sources", () => {
    const project = (observation: Record<string, unknown>) => {
      const result = toStatisticsObservation(observation);
      return result && { size: result.avalancheSize, trigger: result.triggerType };
    };
    // Lawis
    expect(
      project({
        $type: "Avalanche",
        eventDate: "2026-01-05T10:00:00",
        $data: { avalanche: { size: { id: 3 }, release: { text: "artificial" } } },
      }),
    ).toEqual({ size: 3, trigger: "artificial" });
    // LoLaKronos, Snobs
    expect(project({ eventDate: "2026-01-05", avalancheSize: "medium", avalancheRelease: "spontaneous" })).toEqual({
      size: 2,
      trigger: "spontaneous",
    });
    // LwdKip
    expect(project({ eventDate: "2026-01-05", $data: { LAWINENGROESSE: "sehr groß", SPRENGUNG: 1 } })).toEqual({
      size: 4,
      trigger: "artificial",
    });
    // dialog rows
    expect(
      project({
        eventDate: "2026-01-05",
        $extraDialogRows: [
          { label: "observations.avalancheSize", value: "2" },
          { label: "trigger", value: "remote" },
        ],
      }),
    ).toEqual({ size: 2, trigger: "artificial" });
    expect(project({ eventDate: "2026-01-05" })).toEqual({ size: null, trigger: "unknown" });
  });

  test("keeps only the basic fields and drops observations without date", () => {
    const result = toStatisticsObservation({
      $type: "Avalanche",
      eventDate: new Date("2026-01-05T10:00:00Z"),
      region: "AT-07-01",
      content: "long text",
      $externalImgs: ["a.jpg"],
    });
    expect(result).toEqual({
      type: "Avalanche",
      eventDate: Date.parse("2026-01-05T10:00:00Z"),
      region: "AT-07-01",
      avalancheSize: null,
      triggerType: "unknown",
    });
    expect(toStatisticsObservation({ eventDate: "invalid" })).toBeNull();
  });
});

test.describe("plot styles", () => {
  const option = {
    title: { text: "Title", subtext: "Subtitle" },
    legend: { type: "scroll" },
    tooltip: { trigger: "axis" },
    dataZoom: [{ type: "inside" }],
    grid: {},
    xAxis: { type: "time" },
    yAxis: [{ type: "value", name: "Count", nameLocation: "middle" }],
    series: [{ type: "line", lineStyle: { width: 0.5 } }, { type: "bar" }],
  } as never;

  test("screen keeps tooltip and zoom and puts the legend on top", () => {
    const styled = applyPlotStyle(option, PLOT_STYLES.screen) as Loose;
    expect(styled.tooltip).toEqual({ trigger: "axis" });
    expect(styled.dataZoom).toHaveLength(1);
    expect(styled.legend[0].top).toBeGreaterThan(0);
    expect(styled.legend[0].bottom).toBeUndefined();
    expect(styled.grid[0].top).toBeGreaterThan(styled.legend[0].top);
  });

  test("tooltips are kept on screen and in the preview of every preset, but not in the export", () => {
    const map = { geo: { map: "x", tooltip: { show: true } }, series: [{ type: "scatter", tooltip: { show: true } }] };
    const tooltips = (styled: Loose) => [styled.tooltip, styled.geo[0].tooltip, styled.series[0].tooltip];
    const shown = [undefined, { show: true }, { show: true }];
    const hidden = [{ show: false }, { show: false }, { show: false }];
    expect(tooltips(applyPlotStyle(map as never, PLOT_STYLES.screen) as Loose)).toEqual(shown);
    for (const styleId of ["pptx", "blog", "a4-portrait"] as const) {
      const style = PLOT_STYLES[styleId];
      expect(tooltips(applyPlotStyle(map as never, style, { tooltip: true }) as Loose), styleId).toEqual(shown);
      expect(tooltips(applyPlotStyle(map as never, style) as Loose), styleId).toEqual(hidden);
    }
  });

  test("pptx scales fonts and lines and drops interactive components", () => {
    const style = PLOT_STYLES.pptx;
    const styled = applyPlotStyle(option, style) as Loose;
    expect(styled.tooltip).toEqual({ show: false });
    expect(styled.dataZoom).toEqual([]);
    expect(styled.animation).toBe(false);
    expect(styled.backgroundColor).toBe("transparent");
    expect(styled.legend[0].bottom).toBeDefined();
    expect(styled.title[0].textStyle.fontSize).toBeGreaterThan(style.fontSize);
    expect(styled.yAxis[0].axisLabel.fontSize).toBe(style.fontSize);
    expect(styled.series[0].lineStyle.width).toBe(0.5 * style.lineWidth);
    expect(styled.series[1].lineStyle).toBeUndefined();
  });

  test("a4 hides the title and uses a white background", () => {
    const styled = applyPlotStyle(option, PLOT_STYLES["a4-portrait"]) as Loose;
    expect(styled.title).toEqual({ show: false });
    expect(styled.backgroundColor).toBe("#ffffff");
  });

  test("font families can be written into SVG attributes", () => {
    for (const style of Object.values(PLOT_STYLES)) {
      expect(style.fontFamily, style.id).not.toContain('"');
    }
  });
});

test.describe("incident helpers", () => {
  test("chunkBySeason splits the range on 1 October", () => {
    expect(chunkBySeason("2025-09-01", "2026-11-05")).toEqual([
      { start: "2025-09-01", end: "2025-09-30" },
      { start: "2025-10-01", end: "2026-09-30" },
      { start: "2026-10-01", end: "2026-11-05" },
    ]);
    expect(chunkBySeason("2026-01-01", "2026-01-31")).toEqual([{ start: "2026-01-01", end: "2026-01-31" }]);
    expect(chunkBySeason("2026-02-01", "2026-01-01")).toEqual([]);
  });

  test("the incident projection counts victims and looks up missing micro-regions", () => {
    const victims = [
      { caught: "Involved", burialDegree: "FullyBuried", fatalInjured: "Fatal" },
      { caught: "Involved", burialDegree: "NotBuried", fatalInjured: "Uninjured" },
      { caught: "NotInvolved" },
    ] as never;
    expect(
      toStatisticsIncident({
        id: "1",
        dateTime: new Date("2026-01-02T10:00:00Z"),
        latitude: 47,
        longitude: 11,
        location: "Somewhere",
        avalancheRegion: "AT-07-01",
        victimInformation: victims,
      }),
    ).toEqual({
      id: "1",
      dateTime: Date.parse("2026-01-02T10:00:00Z"),
      latitude: 47,
      longitude: 11,
      location: "Somewhere",
      microRegion: "AT-07-01",
      victims: 2,
      fatalities: 1,
    });
    // only the (public) summary, no micro-region
    const summaryOnly = toStatisticsIncident(
      {
        dateTime: new Date("2026-01-02T10:00:00Z"),
        latitude: 47,
        longitude: 11,
        involvementsFatalitiesBurials: { numberInvolved: 4, fatalities: 3 },
      },
      () => "AT-07-02",
    );
    expect([summaryOnly?.microRegion, summaryOnly?.victims, summaryOnly?.fatalities]).toEqual(["AT-07-02", 4, 3]);
    expect(toStatisticsIncident({ dateTime: new Date("2026-01-02"), latitude: undefined, longitude: 11 })).toBeNull();
  });
});
