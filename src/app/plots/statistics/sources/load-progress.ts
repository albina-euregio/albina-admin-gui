import type { DataKey } from "../core/plot-definition";

/** Data keys that are loaded from the server; trainings and the reference are entered by the user. */
export type LoadedDataKey = Exclude<DataKey, "trainings" | "reference">;

export interface SourceProgress {
  source: LoadedDataKey;
  /** Finished units (days, chunks, regions …) of this source. */
  done: number;
  total: number;
}

export interface ProgressStep {
  /** One more unit finished. */
  step(): void;
  /** All units finished (cached, failed or loaded at once). */
  finish(): void;
}

/**
 * Tracks the progress of one load over all sources and reports a snapshot after every change.
 */
export class LoadProgress {
  private readonly sources = new Map<LoadedDataKey, { done: number; total: number }>();

  constructor(private readonly onChange: (snapshot: SourceProgress[]) => void = () => undefined) {}

  start(source: LoadedDataKey, total: number): ProgressStep {
    const entry = { done: 0, total: Math.max(1, total) };
    this.sources.set(source, entry);
    this.emit();
    return {
      step: () => {
        if (entry.done >= entry.total) return;
        entry.done++;
        this.emit();
      },
      finish: () => {
        if (entry.done === entry.total) return;
        entry.done = entry.total;
        this.emit();
      },
    };
  }

  snapshot(): SourceProgress[] {
    return [...this.sources].map(([source, { done, total }]) => ({ source, done, total }));
  }

  private emit(): void {
    this.onChange(this.snapshot());
  }
}

/** Share of finished units over all sources, 0–1; every source has the same weight per unit. */
export function progressFraction(snapshot: readonly SourceProgress[]): number {
  const total = snapshot.reduce((sum, s) => sum + s.total, 0);
  return total ? snapshot.reduce((sum, s) => sum + s.done, 0) / total : 0;
}
