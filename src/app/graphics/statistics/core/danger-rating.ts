import { DANGER_RATING_COLORS, DangerRating } from "app/enums/enums";
import type { YAXisComponentOption } from "echarts";

import { DANGER_RATING_ICON_ASPECT } from "./icons";
import type { PlotRenderContext } from "./plot-definition";

/** Danger ratings with a numeric level, in ascending order. */
export const DANGER_RATINGS = [
  DangerRating.low,
  DangerRating.moderate,
  DangerRating.considerable,
  DangerRating.high,
  DangerRating.very_high,
] as const;

export type DangerLevel = 1 | 2 | 3 | 4 | 5;
export const DANGER_LEVELS: readonly DangerLevel[] = [1, 2, 3, 4, 5];

/** `low` → 1 … `very_high` → 5; everything else (missing, no_snow, …) → 0. */
export function dangerLevel(rating: string | null | undefined): number {
  const index = (DANGER_RATINGS as readonly string[]).indexOf(rating?.toLowerCase() ?? "");
  return index + 1;
}

export function dangerColor(level: number): string {
  return DANGER_RATING_COLORS[DANGER_RATINGS[level - 1]] ?? DANGER_RATING_COLORS[DangerRating.missing];
}

/** Darker stroke colours that stay visible on white backgrounds (yellow, light green). */
const DANGER_STROKES = ["#7fbf00", "#b89b00", "#cc6f00", "#b00000", "#111111"];
export function dangerStroke(level: number): string {
  return DANGER_STROKES[level - 1] ?? "#666666";
}

/** `minus` → -0.33, `plus` → +0.33, everything else → 0. */
export function modificatorOffset(modificator: string | null | undefined): number {
  return modificator === "minus" ? -0.33 : modificator === "plus" ? 0.33 : 0;
}

/** Formats a (possibly fractional) danger level as `3`, `3+` or `3-`. */
export function formatDangerLevel(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  const rounded = Math.round(value);
  const diff = value - rounded;
  if (Math.abs(diff) < 0.01) return String(rounded);
  return diff > 0 ? `${rounded}+` : `${rounded}-`;
}

export function dangerRatingLabel(context: PlotRenderContext, level: number): string {
  const rating = DANGER_RATINGS[level - 1];
  return rating ? `${level} ${context.translate(`statistics.dangerRating.${rating}`)}` : "";
}

/**
 * A value axis from 1 to 5 whose labels are the EAWS danger rating icons.
 */
export function dangerRatingAxis(
  context: PlotRenderContext,
  overrides: YAXisComponentOption = {},
): YAXisComponentOption {
  const iconSize = Math.round(context.style.fontSize * 2);
  const rich = Object.fromEntries(
    DANGER_LEVELS.map((level) => [
      `l${level}`,
      {
        height: iconSize,
        width: Math.round(iconSize * DANGER_RATING_ICON_ASPECT),
        backgroundColor: { image: context.icons.dangerRating[level] },
      },
    ]),
  );
  return {
    type: "value",
    min: 0.6,
    max: 5.4,
    name: context.translate("statistics.axis.dangerRating"),
    nameLocation: "middle",
    axisLabel: {
      customValues: [...DANGER_LEVELS],
      formatter: (value: number) => (context.icons.dangerRating[value] ? `{l${value}|}` : String(value)),
      rich,
    },
    axisTick: { customValues: [...DANGER_LEVELS] },
    splitLine: { show: true },
    ...overrides,
  } as YAXisComponentOption;
}
