import { AsyncPipe, DatePipe, Location } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  Injector,
  input,
  model,
  OnDestroy,
  OnInit,
} from "@angular/core";
import { takeUntilDestroyed, toObservable } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router } from "@angular/router";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { BsDropdownModule } from "ngx-bootstrap/dropdown";
import { BsModalService } from "ngx-bootstrap/modal";
import {
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  firstValueFrom,
  map,
  Observable,
  tap,
} from "rxjs";
import { z } from "zod/v4";

import { environment } from "../../environments/environment";
import { ToggleBtnGroup } from "../shared/toggle-btn-group";
import { DisplayMode, isEditableDisplayMode, ZodSchemaFormComponent } from "../shared/zod-schema-form.component";
import { AvyrefCollection, getAvyref, isAvyrefPhoto, withAvyref } from "./avyref";
import { AvyrefDialogComponent } from "./avyref-dialog.component";
import { IncidentReportEditorComponent } from "./incident-report-editor.component";
import * as IncidentModels from "./incident-report.model";
import { IncidentReport } from "./incident-report.model";
import { IncidentRequestError, IncidentService } from "./incident.service";

@Component({
  selector: "app-incident-report",
  templateUrl: "incident-report.component.html",
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    AccordionModule,
    BsDropdownModule,
    FormsModule,
    TranslatePipe,
    ToggleBtnGroup,
    ZodSchemaFormComponent,
    IncidentReportEditorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [IncidentService],
})
export class IncidentReportComponent implements OnInit, OnDestroy {
  authenticationService = inject(AuthenticationService);
  translateService = inject(TranslateService);
  private incidentService = inject(IncidentService);
  private location = inject(Location);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private injector = inject(Injector);
  private modalService = inject(BsModalService);

  // used to prevent redundant saves
  private lastSavedData: string | null = null;
  // Status of the automatic server synchronization, exposed for the template.
  // "blocked" means the report has missing required fields and is not persisted.
  // "forbidden" means the server refused the save, see forbiddenReason.
  saveState: "idle" | "saving" | "saved" | "error" | "blocked" | "forbidden" = "idle";
  updatedAt: Date | null = null;

  readonly IncidentModels = IncidentModels;
  readonly JSON = JSON;
  readonly Object = Object;
  readonly prettifyError = z.prettifyError;
  readonly avyrefEnabled = !!environment.avyrefUrl;
  readonly isAvyrefPhoto = isAvyrefPhoto;
  readonly getAvyref = getAvyref;

  readonly disabled = input<boolean>(false);
  readonly labelI18n = "incidentReport.#";
  readonly helpI18n = "incidentReportHelp.#";

  readonly DisplayMode = DisplayMode;
  displayMode = DisplayMode.Edit;

  readOnly = false;

  /**
   * The server's explanation after it refused to save the report, which is then locked.
   * Users who may not change the report at all never get here: it is opened read-only (see {@link ngOnInit}).
   */
  forbiddenReason: string | null = null;

  /** Whether all actions on the report are disabled, by the input or by a refused save. */
  get actionsLocked(): boolean {
    return this.disabled() || !!this.forbiddenReason;
  }

  /** Whether editing the report is disabled, as {@link actionsLocked} or because it is verified. */
  get locked(): boolean {
    return this.actionsLocked || this.isHandedOver();
  }

  /** Shows why a request failed, with the server's explanation if it refused the request. */
  private alertError(messageKey: string, error: unknown) {
    console.error(error);
    alert(
      error instanceof IncidentRequestError && error.forbidden
        ? this.translateService.instant("incidentReportUI.forbidden", { reason: error.message })
        : this.translateService.instant(messageKey),
    );
  }

  /** True for any read-only preview mode; gates the print/preview layout in the template. */
  get displayOnly(): boolean {
    return !isEditableDisplayMode(this.displayMode);
  }

  get editDisplayModes(): DisplayMode[] {
    return this.readOnly ? [] : [DisplayMode.Edit, DisplayMode.EditMostRelevant];
  }

  get previewDisplayModes(): DisplayMode[] {
    return [DisplayMode.All, DisplayMode.Public, DisplayMode.FilledOut];
  }
  /**
   * Tabs visible to the current user; the analysis tab is forecaster-only. In the
   * {@link DisplayMode.EditMostRelevant} mode, Other Damages, Incident Analysis and
   * Attachments are dropped entirely: they hold no "most relevant" fields.
   */
  get allTabs() {
    const isMostRelevant = this.displayMode === DisplayMode.EditMostRelevant;
    return [
      { id: "general", label: "incidentReport.generalInformation", schema: IncidentModels.GeneralInformationSchema },
      { id: "bulletin", label: "incidentReport.bulletinInformation", schema: IncidentModels.BulletinInformationSchema },
      {
        id: "avalanche",
        label: "incidentReport.avalancheInformation",
        schema: IncidentModels.AvalancheInformationSchema,
      },
      { id: "group", label: "incidentReport.personInvolvement" },
      ...(isMostRelevant
        ? ([] as const)
        : ([
            { id: "other-damages", label: "incidentReport.otherDamages", schema: IncidentModels.OtherDamagesSchema },
          ] as const)),
      // The incident analysis is forecaster-only.
      ...(this.userCan("VIEW_ANALYSIS") && !isMostRelevant
        ? ([
            { id: "analysis", label: "incidentReport.incidentAnalysis", schema: IncidentModels.IncidentAnalysisSchema },
          ] as const)
        : ([] as const)),
      ...(isMostRelevant
        ? ([] as const)
        : ([{ id: "attachments", label: "incidentReport.incidentAttachments" }] as const)),
    ] as const;
  }

  activeTab: (typeof this.allTabs)[number]["id"] = "general";

  /** Switches the display mode, moving off a tab that the new mode hides. */
  setDisplayMode(mode: DisplayMode) {
    this.displayMode = mode;
    if (!this.allTabs.some((tab) => tab.id === this.activeTab)) {
      this.activeTab = this.allTabs[0].id;
    }
  }

  get prevTab(): (typeof this.allTabs)[number]["id"] {
    const tabs = this.allTabs;
    const index = tabs.findIndex((tab) => tab.id === this.activeTab);
    return tabs[Math.max(index - 1, 0)].id;
  }

  get nextTab(): (typeof this.allTabs)[number]["id"] {
    const tabs = this.allTabs;
    const index = tabs.findIndex((tab) => tab.id === this.activeTab);
    return tabs[Math.min(index + 1, tabs.length - 1)].id;
  }

  /**
   * Whether the report is verified and therefore no longer the responsibility of a user who may not
   * handle verified reports (e.g. FOREMAN): such users may then neither edit, unpublish nor delete
   * it, nor change its status. Publishing remains possible.
   */
  isHandedOver(reportStatus = this.incidentReport().reportStatus): boolean {
    return reportStatus === "Verified" && !this.incidentService.mayHandleVerified();
  }

  /**
   * Whether the current user may perform a report action, combining role and report status.
   */
  userCan(
    op:
      | "DELETE"
      | "PUBLISH"
      | "REPUBLISH"
      | "UNPUBLISH"
      | "CHANGE_STATUS"
      | "CHANGE_STATUS_TO_REVIEW"
      | "CHANGE_STATUS_TO_VERIFIED"
      | "VIEW_ANALYSIS",
    reportStatus = this.incidentReport().reportStatus,
  ): boolean {
    const isForecaster = this.authenticationService.isCurrentUserInRole("FORECASTER");
    const mayChange = this.incidentService.mayChange() && !this.isHandedOver(reportStatus);
    // Publishing is possible in every status, even once verified.
    const canPublish = this.incidentService.canPublish();
    const isPublished = !!this.incidentReport().publishedAt;
    switch (op) {
      case "PUBLISH":
        return canPublish && reportStatus !== "Draft" && this.isReportValid() && !isPublished;
      case "REPUBLISH":
        return canPublish && reportStatus !== "Draft" && this.isReportValid() && isPublished;
      case "UNPUBLISH":
        return canPublish && mayChange && isPublished;
      case "CHANGE_STATUS":
        return mayChange;
      case "CHANGE_STATUS_TO_REVIEW":
        return mayChange;
      case "CHANGE_STATUS_TO_VERIFIED":
        return isForecaster;
      case "VIEW_ANALYSIS":
        return isForecaster;
      case "DELETE":
        return mayChange;
    }
  }

  getTabValidationStatus(tab: (typeof this.allTabs)[number]): z.ZodSafeParseResult<unknown> {
    if (tab.id === "group") {
      return this.getGroupValidationStatus();
    }
    if (!("schema" in tab)) {
      return { success: true, data: null };
    }
    return tab.schema.safeParse(this.incidentReport());
  }

  /**
   * Many tabs (e.g. Other Damages, Analysis) have no required fields, so they safe-parse
   * successfully even when untouched. Use this to tell "validly filled in" apart from "still empty".
   */
  isTabEmpty(tab: (typeof this.allTabs)[number]): boolean {
    const report = this.incidentReport();
    if (tab.id === "group") {
      return report.personInvolvement == null || report.personInvolvement === "Unknown";
    }
    if (!("schema" in tab)) {
      return false;
    }
    return Object.keys(tab.schema.shape).every((key) => this.isValueEmpty(report[key]));
  }

  getTabIconStatus(tab: (typeof this.allTabs)[number]): "valid" | "invalid" | "empty" {
    if (!this.getTabValidationStatus(tab).success) {
      return "invalid";
    }
    return this.isTabEmpty(tab) ? "empty" : "valid";
  }

  private isValueEmpty(value: unknown): boolean {
    if (value == null) {
      return true;
    }
    if (typeof value === "string") {
      return value.trim() === "";
    }
    if (Array.isArray(value)) {
      return value.every((item) => this.isValueEmpty(item));
    }
    if (value instanceof Date) {
      return false;
    }
    if (typeof value === "object") {
      return Object.values(value).every((item) => this.isValueEmpty(item));
    }
    return false;
  }

  getGroupValidationStatus(): z.ZodSafeParseResult<unknown> {
    const report = this.incidentReport();
    const personInvolvement = IncidentModels.IncidentReportSchema.shape.personInvolvement.safeParse(
      report.personInvolvement,
    );
    if (!personInvolvement.success) {
      return personInvolvement;
    }
    if (report.personInvolvement !== "Yes") {
      return { success: true, data: null };
    }
    return IncidentModels.IncidentReportSchema.shape.groupInformation.safeParse(report.groupInformation);
  }

  readonly incidentReport = model<IncidentReport>(
    IncidentModels.IncidentReportSchema.partial().parse({
      author: this.authenticationService.getCurrentAuthor()?.email,
      authorAffiliation: this.authenticationService.getCurrentAuthor()?.organization,
      reportStatus: "Draft",
      personInvolvement: "Unknown",
      groupInformation: [
        {
          anonymousGroupIdentifier: this.translateService.instant("incidentReportUI.groupUnknown"),
        } as IncidentModels.GroupInformation,
      ],
      victimInformation: [],
      attachments: [],
    } satisfies Partial<IncidentReport>) as IncidentReport,
  );

  readonly isReportValid = computed(() => IncidentModels.IncidentReportSchema.safeParse(this.incidentReport()).success);

  collapsedAttachments: Record<string, boolean> = {};

  toggleAttachmentCollapse(fileName: string) {
    this.collapsedAttachments[fileName] = !this.collapsedAttachments[fileName];
  }

  isAttachmentCollapsed(fileName: string): boolean {
    return !!this.collapsedAttachments[fileName];
  }

  /**
   * A staged attachment is only held in memory: it was added before the report
   * had a server-assigned id and is uploaded once the report has been saved.
   */
  isAttachmentStaged(attachment: IncidentModels.IncidentAttachment): boolean {
    return !attachment.id && !!attachment.file;
  }

  readonly hasStagedAttachments = computed(() =>
    (this.incidentReport().attachments ?? []).some((attachment) => this.isAttachmentStaged(attachment)),
  );

  /** Upload state of a staged attachment, `undefined` once it has been uploaded. */
  attachmentUploadState(attachment: IncidentModels.IncidentAttachment): "pending" | "uploading" | "failed" | undefined {
    if (!this.isAttachmentStaged(attachment)) return undefined;
    if (this.uploadingFiles.has(attachment.file)) return "uploading";
    if (this.failedFiles.has(attachment.file)) return "failed";
    return "pending";
  }

  /** Overall upload state of the staged attachments, the most pressing first. */
  stagedUploadState(): "failed" | "uploading" | "awaitingSave" | undefined {
    const states = (this.incidentReport().attachments ?? []).map((a) => this.attachmentUploadState(a));
    if (states.includes("failed")) return "failed";
    if (states.includes("uploading")) return "uploading";
    if (states.includes("pending")) return "awaitingSave";
    return undefined;
  }

  /** Asks before leaving the report (route change) while attachments have not been uploaded yet. */
  canDeactivate(): boolean {
    return (
      !this.hasStagedAttachments() ||
      confirm(this.translateService.instant("incidentReportUI.leaveWithStagedAttachments"))
    );
  }

  /** Asks before closing or reloading the tab while attachments have not been uploaded yet. */
  @HostListener("window:beforeunload", ["$event"])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.hasStagedAttachments()) event.preventDefault();
  }

  retryAttachmentUploads() {
    this.failedFiles.clear();
    this.uploadForbiddenReason = null;
    void this.uploadStagedAttachments();
  }

  isAttachmentValid(attachment: any): boolean {
    return IncidentModels.IncidentAttachmentSchema.safeParse(attachment).success;
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get("id");
    if (!id && !this.incidentService.mayChange()) {
      // Users who may not create incidents get no "new" button; this guards a manually entered URL.
      void this.router.navigate(["/incidents"]);
      return;
    }
    // Users who may not change incidents get no edit button; this guards `readOnly=false` in the URL.
    if (this.route.snapshot.queryParamMap.get("readOnly") === "true" || !this.incidentService.mayChange()) {
      this.setReadOnly();
    }
    if (id) {
      this.loadIncident(id);
    }
    this.startAutoSave();
  }

  private setReadOnly() {
    this.readOnly = true;
    this.displayMode = DisplayMode.All;
  }

  private loadIncident(id: string) {
    this.incidentService.getIncident(id).subscribe({
      next: (report) => {
        this.incidentReport.set(report);
        // The report just loaded from the server is by definition already saved;
        // Without this, autosave would immediately trigger a redundant save.
        this.lastSavedData = this.serializeReport(report);
      },
      error: (error) => console.error("Failed to load incident", error),
    });
  }

  private startAutoSave() {
    this.lastSavedData = this.serializeReport(this.incidentReport());
    toObservable(this.incidentReport, { injector: this.injector })
      .pipe(
        map((report) => this.serializeReport(report)),
        distinctUntilChanged(),
        debounceTime(1000),
        concatMap((data) => this.saveIncident(data)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  /**
   * Serialize the report to JSON, dropping in-memory-only attachment fields and
   * the server-managed top-level `id` and `updatedAt` (the latter two so that
   * folding the assigned id/timestamp back into the report after a save does not
   * register as an edit and trigger a redundant save).
   */
  private serializeReport(report: Partial<IncidentReport>): string {
    const involvementsFatalitiesBurials = {
      ...IncidentModels.computeInvolvementsFatalitiesBurials(report),
      involvementsFatalitiesBurialsComment: report.involvementsFatalitiesBurials?.involvementsFatalitiesBurialsComment,
    };
    return this.serializeReportData({ ...report, involvementsFatalitiesBurials });
  }

  /**
   * Unlike {@link serializeReport} this does NOT recompute
   * `involvementsFatalitiesBurials` from the group/victim arrays.
   */
  private serializeReportData(report: Partial<IncidentReport>): string {
    // Staged attachments do not exist on the server yet; they are added to the
    // payload once they have been uploaded (see uploadStagedAttachments).
    const attachments = report.attachments?.filter((attachment) => !this.isAttachmentStaged(attachment));
    return JSON.stringify({ ...report, attachments, id: undefined, updatedAt: undefined }, (key, value) =>
      key === "file" || key === "$previewUrl" ? undefined : value,
    );
  }

  private saveIncident(data: string): Observable<unknown> {
    if (data === this.lastSavedData) return EMPTY;
    // The server would refuse the save. For a handed-over report this happens after publishing it,
    // which sets publishedAt/publicData locally; a refused save would then lock all actions.
    if (this.readOnly || this.forbiddenReason || this.isHandedOver()) return EMPTY;
    // A report with missing required fields must not be persisted; it stays a
    // local draft until completed. Validity is re-checked on the next change.
    if (!this.isReportValid()) {
      this.saveState = "blocked";
      return EMPTY;
    }
    const region = this.authenticationService.getActiveRegionId();
    if (!region) return EMPTY;
    this.saveState = "saving";
    const id = this.incidentReport().id;
    const request = id
      ? this.incidentService.updateIncident(id, data)
      : this.incidentService.createIncident(region, data);
    return request.pipe(
      tap((view) => {
        this.lastSavedData = data;
        this.saveState = "saved";
        // Fold the server-assigned id and updatedAt into the report so it is the
        // single source of truth for subsequent saves, attachments, publishing,
        // etc. Both are dropped from the serialized payload, so this does not
        // register as an edit and trigger a redundant save.
        this.incidentReport.update((report) => ({ ...report, id: view.id, updatedAt: view.updatedAt }));
        // After the first save of a new report, update the URL from /incidents/new
        // to /incidents/{id} so that F5 reloads the same report.
        if (!id) {
          this.location.replaceState(`/incidents/${view.id}`);
        }
        void this.uploadStagedAttachments();
      }),
      catchError((error) => {
        console.error("Failed to save incident", error);
        if (error instanceof IncidentRequestError && error.forbidden) {
          // e.g. a published incident or one of another region; retrying would be refused again.
          this.forbiddenReason = error.message;
          this.saveState = "forbidden";
        } else {
          this.saveState = "error";
        }
        return EMPTY;
      }),
    );
  }

  ngOnDestroy() {
    Object.values(this.attachments).forEach(async (url) => URL.revokeObjectURL(await url));
    this.stagedPreviewUrls.forEach(async (url) => URL.revokeObjectURL(await url));
  }

  onReportStatusChange(reportStatus: IncidentReport["reportStatus"]) {
    const currentAuthor = this.authenticationService.getCurrentAuthor();
    this.incidentReport.set({
      ...this.incidentReport(),
      reportStatus,
      author: currentAuthor?.email ?? this.incidentReport().author,
      authorAffiliation: currentAuthor?.organization ?? this.incidentReport().authorAffiliation,
    });
  }

  async uploadIncidentAttachment($event: Event) {
    const input = $event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || this.locked) {
      return;
    }
    const staged: IncidentModels.IncidentAttachment = {
      dateAdded: new Date(),
      dateCreated: undefined as unknown as Date,
      file,
      fileName: file.name,
      mediaType: file.type,
      credit: "",
    };
    this.stagedPreviewUrls.set(file, Promise.resolve(URL.createObjectURL(file)));
    this.incidentReport.update((report) => ({ ...report, attachments: [...(report.attachments ?? []), staged] }));
    await this.uploadStagedAttachments();
  }

  /** Files of staged attachments whose upload is currently in flight. */
  private readonly uploadingFiles = new Set<File>();
  /** Files of staged attachments whose last upload attempt failed. */
  private readonly failedFiles = new Set<File>();
  /** The server's explanation after it refused an attachment upload; cleared on retry. */
  uploadForbiddenReason: string | null = null;

  /** The id each staged file got from its upload, for results saved after it replaced the entry. */
  private readonly uploadedIds = new WeakMap<File, IncidentModels.IncidentAttachment["id"]>();

  /**
   * Uploads all staged attachments, provided the report has already been saved.
   * Each uploaded attachment replaces its staged entry, keeping the metadata the
   * user entered in the meantime. The resulting report change is then persisted
   * by the autosave. Failed uploads stay staged; they are retried on the next successful
   * save, on adding another attachment or via {@link retryAttachmentUploads}
   * (only the latter after the server refused an upload).
   */
  private async uploadStagedAttachments() {
    const id = this.incidentReport().id;
    // After a refused upload, only an explicit retry tries again.
    if (!id || this.uploadForbiddenReason) return;
    const staged = (this.incidentReport().attachments ?? []).filter(
      (attachment) => this.isAttachmentStaged(attachment) && !this.uploadingFiles.has(attachment.file),
    );
    for (const attachment of staged) {
      const file = attachment.file;
      // Re-check: a concurrent call (triggered by an autosave while this loop awaits an upload)
      // may have picked up this file meanwhile, or it may have been removed.
      const current = (this.incidentReport().attachments ?? []).find((a) => a.file === file);
      if (!current || !this.isAttachmentStaged(current) || this.uploadingFiles.has(file)) continue;
      this.uploadingFiles.add(file);
      this.failedFiles.delete(file);
      try {
        const uploaded = await firstValueFrom(this.incidentService.uploadIncidentAttachment(id, attachment));
        const isStillPresent = (this.incidentReport().attachments ?? []).some((a) => a.file === file);
        if (!isStillPresent) {
          // The attachment was removed while being uploaded.
          await firstValueFrom(this.incidentService.deleteIncidentAttachment(id, uploaded));
          continue;
        }
        this.uploadedIds.set(file, uploaded.id);
        const previewUrl = this.stagedPreviewUrls.get(file);
        if (previewUrl) {
          this.attachments[uploaded.id] = previewUrl;
          this.stagedPreviewUrls.delete(file);
        }
        this.incidentReport.update((report) => ({
          ...report,
          attachments: (report.attachments ?? []).map((a) =>
            a.file === file
              ? {
                  ...a,
                  id: uploaded.id,
                  dateAdded: uploaded.dateAdded ?? a.dateAdded,
                  fileName: uploaded.fileName ?? a.fileName,
                  mediaType: uploaded.mediaType ?? a.mediaType,
                  file: undefined,
                }
              : a,
          ),
        }));
      } catch (error) {
        console.error("Failed to upload attachment", file.name, error);
        this.failedFiles.add(file);
        if (error instanceof IncidentRequestError && error.forbidden) {
          // Further uploads would be refused as well: mark them failed without trying.
          // Only the attachments are affected; the report itself can still be saved.
          this.uploadForbiddenReason = error.message;
          staged.forEach((a) => this.failedFiles.add(a.file));
          break;
        }
      } finally {
        this.uploadingFiles.delete(file);
      }
    }
  }

  updateAttachment(index: number, updatedAttachment: z.infer<typeof IncidentModels.IncidentAttachmentSchema>) {
    const attachments = this.incidentReport().attachments ?? [];
    attachments.splice(index, 1, updatedAttachment);
    this.incidentReport.set({ ...this.incidentReport(), attachments });
  }

  async removeAttachment(index: number) {
    const attachment = this.incidentReport().attachments[index];
    if (this.locked) return;
    const message = this.translateService.instant("incidentReportUI.dropAttachment", {
      fileName: attachment.fileName,
    });
    if (!confirm(message)) return;
    if (attachment.id) {
      try {
        await firstValueFrom(this.incidentService.deleteIncidentAttachment(this.incidentReport().id, attachment));
      } catch (error) {
        this.alertError("incidentReportUI.removeAttachmentError", error);
        return;
      }
      this.attachments[attachment.id]?.then((url) => URL.revokeObjectURL(url));
    } else if (attachment.file) {
      this.stagedPreviewUrls.get(attachment.file)?.then((url) => URL.revokeObjectURL(url));
      this.stagedPreviewUrls.delete(attachment.file);
    }
    this.incidentReport.update((report) => ({
      ...report,
      attachments: (report.attachments ?? []).filter((a) => a !== attachment),
    }));
  }

  /** Opens the photo in avyref, continuing from its stored result; saving stores the new one. */
  async openAvyref(attachment: IncidentModels.IncidentAttachment) {
    if (!this.avyrefEnabled || !isAvyrefPhoto(attachment)) return;
    // A staged attachment still holds its file; an uploaded one is read from the preview cache.
    let photo: Blob | undefined = this.isAttachmentStaged(attachment) ? (attachment.file ?? undefined) : undefined;
    if (!photo) {
      const url = await this.getAttachmentPreviewUrl(attachment);
      if (!url) return;
      photo = await fetch(url).then((res) => res.blob());
    }
    const report = this.incidentReport();
    const author = this.authenticationService.getCurrentAuthor();
    const hasPosition = report.latitude != null && report.longitude != null;
    this.modalService.show(AvyrefDialogComponent, {
      class: "modal-fullscreen",
      ignoreBackdropClick: true,
      keyboard: false,
      initialState: {
        photo,
        fileName: attachment.fileName ?? undefined,
        geojson: getAvyref(attachment),
        editor: author?.email
          ? { name: author.name || author.email, email: author.email, organization: author.organization ?? "" }
          : undefined,
        locale: this.translateService.currentLang() === "de" ? "de" : "en",
        // Only a start for photos without GPS: the incident is where the avalanche is, not the camera.
        fallbackPosition: hasPosition ? { lat: report.latitude, lng: report.longitude } : undefined,
        onSave: (geojson: AvyrefCollection) => this.saveAvyref(attachment, geojson),
        incident: true,
        persons: this.incidentReport().victimInformation?.map((v) => ({
          personId: v.id,
          label: v.anonymousVictimIdentifier,
        })),
      },
    });
  }

  /**
   * Stores the result on the attachment it was opened for. A staged attachment is found by its file,
   * or by the id its upload got if the upload finished while avyref was open. The upload keeps
   * `customData`, so the result reaches the server with the next autosave.
   */
  private saveAvyref(opened: IncidentModels.IncidentAttachment, geojson: AvyrefCollection) {
    const id = opened.id ?? (opened.file ? this.uploadedIds.get(opened.file) : undefined);
    const isOpened = (a: IncidentModels.IncidentAttachment) =>
      id ? a.id === id : !!opened.file && a.file === opened.file;
    const report = this.incidentReport();
    const attachments = (report.attachments ?? []).map((a) => (isOpened(a) ? withAvyref(a, geojson) : a));
    this.incidentReport.set({ ...report, attachments });
  }

  deleteIncident() {
    if (!this.userCan("DELETE") || this.locked) return;
    const message = this.translateService.instant("incidentReportUI.deleteIncidentConfirm");
    if (!confirm(message)) return;
    // A report that never became valid was never saved to the server, so there is nothing to delete there.
    if (!this.incidentReport().id) {
      this.router.navigate(["/incidents"]);
      return;
    }
    this.incidentService.deleteIncident(this.incidentReport().id).subscribe({
      next: () => this.router.navigate(["/incidents"]),
      error: (error) => this.alertError("incidentReportUI.deleteIncidentError", error),
    });
  }

  async publishIncident(confirmMessageKey: string) {
    if ((!this.userCan("PUBLISH") && !this.userCan("REPUBLISH")) || this.actionsLocked) return;
    if (!confirm(this.translateService.instant(confirmMessageKey))) return;
    const publicReport = IncidentModels.toPublicIncidentReport(this.incidentReport());
    console.info("Publishing report", publicReport);
    // Serialize verbatim: toPublicIncidentReport has already computed the
    // involvement counts from the full data and emptied the group/victim arrays.
    // Recomputing here would zero the counts.
    const data = this.serializeReportData(publicReport);
    let report: IncidentReport;
    try {
      report = await firstValueFrom(this.incidentService.publishIncident(this.incidentReport().id, data));
    } catch (error) {
      this.alertError("incidentReportUI.publishIncidentError", error);
      return;
    }
    this.incidentReport.set(report);
    alert(this.translateService.instant("incidentReportUI.publishIncidentSuccess"));
  }

  async unpublishIncident() {
    if (!this.userCan("UNPUBLISH")) return;
    if (!confirm(this.translateService.instant("incidentReportUI.unpublishIncidentConfirm"))) return;
    try {
      await firstValueFrom(this.incidentService.unpublishIncident(this.incidentReport().id));
    } catch (error) {
      this.alertError("incidentReportUI.unpublishIncidentError", error);
      return;
    }
    this.incidentReport.update((report) => ({ ...report, publishedAt: undefined }));
    alert(this.translateService.instant("incidentReportUI.unpublishIncidentSuccess"));
  }

  attachments: Record<IncidentModels.IncidentAttachment["id"], Promise<ReturnType<typeof URL.createObjectURL>>> = {};

  /** Local previews of staged attachments, keyed by their file. */
  private readonly stagedPreviewUrls = new Map<File, Promise<ReturnType<typeof URL.createObjectURL>>>();

  getAttachmentPreviewUrl(
    attachment: IncidentModels.IncidentAttachment,
  ): Promise<ReturnType<typeof URL.createObjectURL>> {
    if (attachment?.file && !attachment.id) {
      return attachment.mediaType?.startsWith("image/") ? this.stagedPreviewUrls.get(attachment.file) : undefined;
    }
    if (!attachment?.id) return;
    if (!attachment.mediaType?.startsWith("image/")) return;
    return (this.attachments[attachment.id] ??= this.incidentService
      .getIncidentAttachment(this.incidentReport().id, attachment)
      .toPromise()
      .then((blob) => {
        const typedBlob = new Blob([blob], { type: attachment.mediaType });
        return URL.createObjectURL(typedBlob);
      }));
  }
}
