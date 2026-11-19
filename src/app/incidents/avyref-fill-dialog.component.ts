import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from "@angular/core";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { BsModalRef } from "ngx-bootstrap/modal";
import { z } from "zod/v4";

import { widgetRegistry } from "../shared/zod-schema-form.widget-registry";
import { unwrap } from "../shared/zod-util";
import { AvyrefChange } from "./avyref";
import { IncidentReportSchema } from "./incident-report.model";

interface Row {
  change: AvyrefChange;
  label: string;
  current?: string;
  next: string;
  /** Coordinate lists, shown as a scrollable block with their number of points. */
  multiline: boolean;
  currentPoints?: number;
  nextPoints?: number;
}

/**
 * Dialog that shows what filling the report from avyref would change, side by side with the report's
 * values, and lets the user pick which of them to take over. Open it through
 * {@link BsModalService.show} with the fields below as `initialState`; `onApply` is called with the
 * chosen changes, and the dialog closes.
 */
@Component({
  selector: "app-avyref-fill-dialog",
  imports: [TranslatePipe],
  template: `
    <div class="modal-header">
      <h5 class="modal-title"><i class="icon-avyref"></i> {{ "incidentReportUI.avyrefFill.title" | translate }}</h5>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'incidentReportUI.avyrefCancel' | translate"
        (click)="cancel()"
      ></button>
    </div>
    <div class="modal-body">
      @if (source) {
        <p class="text-secondary small mb-2">{{ source }}</p>
      }
      <p class="mb-3">{{ "incidentReportUI.avyrefFill.intro" | translate }}</p>
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead>
            <tr>
              <th scope="col" class="text-center" style="width: 2.5rem">
                <input
                  type="checkbox"
                  class="form-check-input"
                  [checked]="allSelected()"
                  [indeterminate]="!allSelected() && selected().size > 0"
                  (change)="toggleAll()"
                  [attr.aria-label]="'incidentReportUI.avyrefFill.selectAll' | translate"
                />
              </th>
              <th scope="col">{{ "incidentReportUI.avyrefFill.property" | translate }}</th>
              <th scope="col">{{ "incidentReportUI.avyrefFill.current" | translate }}</th>
              <th scope="col">{{ "incidentReportUI.avyrefFill.avyref" | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows; track row.change.key) {
              @let checked = selected().has(row.change.key);
              <tr [class.table-active]="checked">
                <td class="text-center">
                  <input
                    type="checkbox"
                    class="form-check-input"
                    [id]="'avyref-fill-' + row.change.key"
                    [checked]="checked"
                    (change)="toggle(row.change.key)"
                  />
                </td>
                <td>
                  <label class="form-check-label" [for]="'avyref-fill-' + row.change.key">{{ row.label }}</label>
                  @if (row.current !== undefined) {
                    <div>
                      <span class="badge text-bg-warning">{{
                        "incidentReportUI.avyrefFill.overwrites" | translate
                      }}</span>
                    </div>
                  }
                </td>
                <td [class.text-decoration-line-through]="checked && row.current !== undefined" class="text-secondary">
                  @if (row.current === undefined) {
                    <span class="fst-italic">{{ "incidentReportUI.avyrefFill.empty" | translate }}</span>
                  } @else if (row.multiline) {
                    <div class="small">
                      {{ "incidentReportUI.avyrefFill.points" | translate: { count: row.currentPoints } }}
                    </div>
                    <pre class="coordinates">{{ row.current }}</pre>
                  } @else {
                    {{ row.current }}
                  }
                </td>
                <td [class.fw-semibold]="checked">
                  @if (row.multiline) {
                    <div class="small">
                      {{ "incidentReportUI.avyrefFill.points" | translate: { count: row.nextPoints } }}
                    </div>
                    <pre class="coordinates">{{ row.next }}</pre>
                  } @else {
                    {{ row.next }}
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-outline-secondary" (click)="cancel()">
        {{ "incidentReportUI.avyrefCancel" | translate }}
      </button>
      <button type="button" class="btn btn-outline-primary" [disabled]="!selected().size" (click)="applySelected()">
        {{ "incidentReportUI.avyrefFill.applySelected" | translate: { count: selected().size } }}
      </button>
      <button type="button" class="btn btn-primary" (click)="applyAll()">
        <i class="ph ph-arrows-counter-clockwise"></i> {{ "incidentReportUI.avyrefFill.overwriteAll" | translate }}
      </button>
    </div>
  `,
  styles: `
    .coordinates {
      max-height: 6rem;
      overflow: auto;
      margin: 0;
      font-size: 0.75rem;
      white-space: pre;
    }
  `,
})
export class AvyrefFillDialogComponent implements OnInit {
  private bsModalRef = inject(BsModalRef);
  private translateService = inject(TranslateService);

  // initialState
  changes!: AvyrefChange[];
  /** The avalanche the values come from. */
  source?: string;
  onApply!: (changes: AvyrefChange[]) => void;

  rows: Row[] = [];
  readonly selected = signal<ReadonlySet<AvyrefChange["key"]>>(new Set());
  readonly allSelected = computed(() => this.selected().size === this.rows.length);

  ngOnInit() {
    this.rows = this.changes.map((change) => this.toRow(change));
    // Empty fields are filled, existing values are only overwritten when the user chooses so.
    this.selected.set(new Set(this.changes.filter((c) => c.current === undefined).map((c) => c.key)));
  }

  toggle(key: AvyrefChange["key"]) {
    const selected = new Set(this.selected());
    if (!selected.delete(key)) selected.add(key);
    this.selected.set(selected);
  }

  toggleAll() {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.rows.map((r) => r.change.key)));
  }

  applySelected() {
    const selected = this.selected();
    this.apply(this.changes.filter((c) => selected.has(c.key)));
  }

  applyAll() {
    this.apply(this.changes);
  }

  cancel() {
    this.bsModalRef.hide();
  }

  private apply(changes: AvyrefChange[]) {
    this.bsModalRef.hide();
    if (changes.length) this.onApply(changes);
  }

  private toRow(change: AvyrefChange): Row {
    const multiline = change.key === "lineCoordinatesText" || change.key === "polygonCoordinatesText";
    const label =
      change.key === "point"
        ? this.translateService.instant("incidentReportUI.avyrefFill.point")
        : this.translateService.instant(`incidentReport.${change.key}`);
    const format = (value: unknown) => (value === undefined ? undefined : this.format(change.key, value));
    const points = (value: unknown) =>
      typeof value === "string" ? value.split("\n").filter((l) => l.trim()).length : undefined;
    return {
      change,
      label,
      current: format(change.current),
      next: format(change.next) ?? "",
      multiline,
      currentPoints: points(change.current),
      nextPoints: points(change.next),
    };
  }

  /** The value as the form shows it: enum values translated, numbers with their unit. */
  private format(key: AvyrefChange["key"], value: unknown): string {
    if (key === "point") {
      const { lat, lng } = value as { lat: number; lng: number };
      return `${lat}, ${lng}`;
    }
    const shape = IncidentReportSchema.shape as Record<string, z.ZodType>;
    const widget = shape[key] ? widgetRegistry.get(unwrap(shape[key])) : undefined;
    if (typeof value === "number") return widget?.unit ? `${value} ${widget.unit}` : String(value);
    if (typeof value === "string" && key !== "lineCoordinatesText" && key !== "polygonCoordinatesText") {
      const i18nKey = (widget?.valueI18n || `${key}.#`).replace("#", value);
      const translated = this.translateService.instant(i18nKey);
      return translated && translated !== i18nKey ? translated : value;
    }
    return String(value);
  }
}
