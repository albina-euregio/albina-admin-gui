import { Component, computed, input, linkedSignal, signal } from "@angular/core";
import { form, FormField } from "@angular/forms/signals";
import type { ECharts, EChartsCoreOption } from "echarts/core";
import { NgxEchartsDirective } from "ngx-echarts";

import { PLOT_STYLE_IDS, type PlotStyleId } from "./plot-definition";
import { applyPlotStyle, PLOT_STYLES } from "./plot-styles";

@Component({
  selector: "app-statistics-plot",
  imports: [FormField, NgxEchartsDirective],
  templateUrl: "./statistics-plot.component.html",
  styleUrl: "./statistics-plot.component.scss",
})
export class StatisticsPlotComponent {
  readonly options = input.required<EChartsCoreOption>();
  readonly styleId = input<PlotStyleId>("screen");
  readonly fileName = input("statistics");
  readonly styleIds = PLOT_STYLE_IDS;
  readonly formModel = linkedSignal(() => ({ styleId: this.styleId() }));
  readonly fields = form(this.formModel);
  readonly style = computed(() => PLOT_STYLES[this.fields.styleId().value()]);
  readonly styledOptions = computed(() => applyPlotStyle(this.options(), this.style()));
  readonly chart = signal<ECharts | undefined>(undefined);
  readonly exportError = signal<string | null>(null);

  protected onChartInit(chart: ECharts): void {
    this.chart.set(chart);
  }

  protected async exportChart(format: "png" | "svg"): Promise<void> {
    const chart = this.chart();
    if (!chart) return;

    this.exportError.set(null);
    try {
      const style = this.style();
      const dataUrl =
        format === "svg" ? this.exportSvg(chart) : await this.exportPng(chart, style.pixelRatio, style.background);
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `${this.fileName()}.${format}`;
      link.click();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.exportError.set(`Failed to export ${format.toUpperCase()}: ${message}`);
      console.error("Statistics plot export failed:", error);
    }
  }

  private exportSvg(chart: ECharts): string {
    const svg = chart.renderToSVGString();
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private async exportPng(chart: ECharts, pixelRatio: number, background: string): Promise<string> {
    const svg = chart.renderToSVGString();
    const objectUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();

      const width = chart.getWidth();
      const height = chart.getHeight();
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Unable to create a canvas context for PNG export.");
      }

      context.scale(pixelRatio, pixelRatio);
      if (background !== "transparent") {
        context.fillStyle = background;
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(image, 0, 0, width, height);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
