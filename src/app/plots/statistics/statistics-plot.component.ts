import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
  afterNextRender,
  effect,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import type { EChartsOption, GeoComponentOption, MapSeriesOption } from "echarts";
import type { ECharts } from "echarts/core";
import { NgxEchartsDirective } from "ngx-echarts";

import { PLOT_STYLE_IDS, type PlotDefinition, type PlotStyleId } from "./core/plot-definition";
import {
  copyBlobToClipboard,
  downloadBlob,
  exportPlot,
  type ExportFormat,
  legendSelection,
  withoutDisabledSeries,
} from "./core/plot-export";
import { applyPlotStyle, PLOT_STYLES } from "./core/plot-styles";

/**
 * One plot card: header with style preset and export buttons, the chart (scaled down if the preset
 * is wider than the card) and a message instead of the chart if the plot cannot be shown.
 *
 * The plot definition builds the option for the selected preset, see `optionFor`.
 */
@Component({
  selector: "app-statistics-plot",
  imports: [FormsModule, NgxEchartsDirective, TranslatePipe],
  templateUrl: "./statistics-plot.component.html",
  styleUrl: "./statistics-plot.component.scss",
})
export class StatisticsPlotComponent {
  private readonly translateService = inject(TranslateService);

  readonly plot = input.required<PlotDefinition<unknown>>();
  /** Builds the unstyled option for a preset; `null` while there is nothing to show. */
  readonly optionFor = input.required<((styleId: PlotStyleId) => EChartsOption) | null>();
  /** Shown instead of the chart, e.g. unmet constraints or no data. */
  readonly message = input<string | null>(null);
  readonly fileName = input("statistics");

  protected readonly styleIds = PLOT_STYLE_IDS;
  protected readonly styleId = signal<PlotStyleId>("screen");
  protected readonly style = computed(() => PLOT_STYLES[this.styleId()]);
  protected readonly exportTitle = signal(false);
  protected readonly showRegionNumbers = signal(true);
  protected readonly option = computed(() => {
    const optionFor = this.optionFor();
    return optionFor ? applyPlotStyle(optionFor(this.styleId()), this.style(), { tooltip: true }) : null;
  });
  /** Re-creates the chart whenever the preset changes, since init options cannot be updated. */
  protected readonly charts = computed(() => [this.style()]);
  protected readonly initOpts = computed(() => ({
    renderer: "svg" as const,
    width: this.style().widthPx ?? undefined,
    height: this.style().heightPx,
  }));

  private readonly previewHost = viewChild<ElementRef<HTMLElement>>("previewHost");
  private readonly availableWidth = signal(0);
  protected readonly scale = computed(() => {
    const width = this.style().widthPx;
    const available = this.availableWidth();
    return width && available ? Math.min(1, available / width) : 1;
  });

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly copied = signal(false);
  private chart?: ECharts;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const host = this.previewHost()?.nativeElement;
      if (!host) return;
      const observer = new ResizeObserver(([entry]) => this.availableWidth.set(entry.contentRect.width));
      observer.observe(host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    effect(() => {
      const showTitle = this.exportTitle();
      this.showRegionNumbers();
      const chart = this.chart;
      if (!chart) return;
      const optionFor = this.optionFor();
      if (!optionFor) return;

      const option = applyPlotStyle(
        this.configureMap(optionFor(this.styleId())),
        { ...this.style(), showTitle },
        // the preview shows the tooltips of every preset; the export drops them
        { tooltip: true },
      );

      chart.setOption(option, {
        notMerge: false,
        lazyUpdate: true,
      });
    });
    effect(() => {
      const style = this.style();
      this.exportTitle.set(style.showTitle);
    });
  }

  protected onChartInit(chart: ECharts): void {
    this.chart = chart;
  }

  protected setStyle(styleId: PlotStyleId): void {
    this.chart = undefined;
    this.styleId.set(styleId);
  }

  protected async export(format: ExportFormat, target: "download" | "clipboard" = "download"): Promise<void> {
    const optionFor = this.optionFor();
    if (!optionFor) return;
    const style = { ...this.style(), showTitle: this.exportTitle() };
    const size = {
      width: style.widthPx ?? this.chart?.getWidth() ?? 1000,
      height: style.widthPx ? style.heightPx : (this.chart?.getHeight() ?? style.heightPx),
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      const selected = this.chart ? legendSelection(this.chart) : {};
      const option = applyPlotStyle(withoutDisabledSeries(this.configureMap(optionFor(style.id)), selected), style);
      const blob = await exportPlot(option, style, size, format);
      if (target === "clipboard") {
        await copyBlobToClipboard(blob);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 1500);
      } else {
        downloadBlob(blob, `${this.fileName()}_${style.id}.${format}`);
      }
    } catch (error) {
      console.error("Statistics plot export failed", error);
      const message = error instanceof Error ? error.message : String(error);
      this.error.set(this.translateService.instant("plots.error.export", { message }));
    } finally {
      this.busy.set(false);
    }
  }

  private configureMap(option: EChartsOption): EChartsOption {
    if (this.plot().type !== "map") return option;
    const show = this.showRegionNumbers();
    const withLabel = <T extends { label?: object }>(item: T): T => ({ ...item, label: { ...item.label, show } });
    const series = option.series ? (Array.isArray(option.series) ? option.series : [option.series]) : [];
    return {
      ...option,
      series: series.map((item) => (item.type === "map" ? withLabel(item as MapSeriesOption) : item)),
      ...(option.geo && {
        geo: (Array.isArray(option.geo) ? option.geo : [option.geo]).map((geo) => withLabel(geo as GeoComponentOption)),
      }),
    };
  }
}
