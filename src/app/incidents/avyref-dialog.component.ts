import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { BsModalRef } from "ngx-bootstrap/modal";

import { environment } from "../../environments/environment";
import { AvyrefCollection, avyrefEmbedUrl, AvyrefHostMessage, AvyrefMessage } from "./avyref";

/** How long avyref may take to announce itself before the dialog suspects it isn't allowed to. */
const READY_TIMEOUT_MS = 20_000;

/**
 * Fullscreen dialog that runs avyref in an iframe on one photo. Open it through
 * {@link BsModalService.show} with the fields below as `initialState`; `onSave` is called with
 * avyref's result when the user saves, and the dialog closes.
 */
@Component({
  selector: "app-avyref-dialog",
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-header gap-3 py-2">
      <h5 class="modal-title text-truncate">
        <i class="ph ph-mountains"></i> avyref
        @if (fileName) {
          <span class="text-secondary fw-normal ms-2">{{ fileName }}</span>
        }
      </h5>
      <div class="flex-grow-1 text-truncate small" [class.text-danger]="error()">
        @if (error(); as message) {
          {{ message }}
        } @else if (state() === "loading") {
          {{ "incidentReportUI.avyrefLoading" | translate }}
        }
      </div>
      <button type="button" class="btn btn-sm btn-outline-secondary" (click)="cancel()">
        {{ "incidentReportUI.avyrefCancel" | translate }}
      </button>
      <button type="button" class="btn btn-sm btn-primary" [disabled]="state() !== 'ready'" (click)="save()">
        <i class="ph ph-floppy-disk"></i> {{ "incidentReportUI.avyrefSave" | translate }}
      </button>
    </div>
    <div class="modal-body p-0 d-flex">
      @if (src) {
        <iframe #frame class="flex-grow-1 border-0" [src]="src" title="avyref" allow="fullscreen"></iframe>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    .modal-body {
      flex: 1 1 auto;
      min-height: 0;
    }
  `,
})
export class AvyrefDialogComponent implements OnInit, OnDestroy {
  private bsModalRef = inject(BsModalRef);
  private sanitizer = inject(DomSanitizer);
  private translateService = inject(TranslateService);

  // initialState
  photo!: Blob;
  fileName?: string;
  /** An earlier result to continue from. */
  geojson?: AvyrefCollection;
  editor?: { name: string; email: string; organization: string };
  locale?: "de" | "en";
  fallbackPosition?: { lat: number; lng: number };
  onSave!: (geojson: AvyrefCollection) => void;
  incident?: boolean;
  persons?: { personId: string; label: string }[];

  readonly frame = viewChild<ElementRef<HTMLIFrameElement>>("frame");
  readonly state = signal<"loading" | "ready" | "saving">("loading");
  readonly error = signal<string | undefined>(undefined);

  src?: SafeResourceUrl;
  private origin?: string;
  /** The user changed something in avyref since it opened. */
  private changed = false;
  private readyTimer?: ReturnType<typeof setTimeout>;
  private readonly onMessage = (e: MessageEvent) => this.handleMessage(e);

  ngOnInit() {
    const url = avyrefEmbedUrl(environment.avyrefUrl);
    if (!url) {
      this.error.set(this.translateService.instant("incidentReportUI.avyrefNoResponse"));
      return;
    }
    this.origin = url.origin;
    this.src = this.sanitizer.bypassSecurityTrustResourceUrl(url.href);
    window.addEventListener("message", this.onMessage);
    this.readyTimer = setTimeout(
      () => this.error.set(this.translateService.instant("incidentReportUI.avyrefNoResponse")),
      READY_TIMEOUT_MS,
    );
  }

  ngOnDestroy() {
    window.removeEventListener("message", this.onMessage);
    clearTimeout(this.readyTimer);
  }

  private post(message: AvyrefHostMessage) {
    const target = this.frame()?.nativeElement.contentWindow;
    if (target && this.origin) target.postMessage(message, this.origin);
  }

  private handleMessage(e: MessageEvent) {
    if (e.origin !== this.origin || e.source !== this.frame()?.nativeElement.contentWindow) return;
    const msg = e.data as AvyrefMessage | undefined;
    switch (msg?.type) {
      case "avyref:ready":
        // Also after a reload of the iframe: avyref then starts over from the stored result.
        clearTimeout(this.readyTimer);
        this.state.set("loading");
        this.error.set(undefined);
        this.changed = false;
        this.post({
          type: "avyref:open",
          photo: this.photo,
          fileName: this.fileName,
          geojson: this.geojson,
          editor: this.editor,
          locale: this.locale,
          fallbackPosition: this.fallbackPosition,
          incident: this.incident,
          persons: this.persons,
        });
        break;
      case "avyref:opened":
        this.state.set("ready");
        if (msg.error) {
          this.error.set(this.translateService.instant("incidentReportUI.avyrefLoadFailed", { error: msg.error }));
        }
        break;
      case "avyref:change":
        this.changed = true;
        break;
      case "avyref:result":
        if (this.state() !== "saving") return;
        if (msg.geojson) {
          this.changed = false;
          this.onSave(msg.geojson);
          this.bsModalRef.hide();
        } else {
          this.state.set("ready");
          this.error.set(this.translateService.instant("incidentReportUI.avyrefNothingToSave"));
        }
        break;
    }
  }

  save() {
    if (this.state() !== "ready") return;
    this.state.set("saving");
    this.error.set(undefined);
    this.post({ type: "avyref:export" });
  }

  cancel() {
    if (this.changed && !confirm(this.translateService.instant("incidentReportUI.avyrefDiscard"))) return;
    this.bsModalRef.hide();
  }
}
