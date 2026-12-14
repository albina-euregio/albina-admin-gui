import { DatePipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  OnInit,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { AvalancheSize } from "app/enums/enums";
import { Bulletin, DangerRating } from "app/models/CAAMLv6";
import { AlbinaLanguage } from "app/models/text.model";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { BsDropdownModule } from "ngx-bootstrap/dropdown";
import { BsModalRef, BsModalService } from "ngx-bootstrap/modal";
import { firstValueFrom } from "rxjs";

import { GeocodingService } from "../observations/geocoding.service";
import { AuthenticationService } from "../providers/authentication-service/authentication.service";
import { BulletinsService } from "../providers/bulletins-service/bulletins.service";
import { AspectsComponent } from "../shared/aspects.component";
import { AvalancheProblemIconsComponent } from "../shared/avalanche-problem-icons.component";
import { DangerRatingComponent } from "../shared/danger-rating.component";
import { parseLeitstelleTirol } from "../shared/leitstelle-tirol";
import { DisplayMode, isEditableDisplayMode, ZodSchemaFormComponent } from "../shared/zod-schema-form.component";
import { isVisibleFieldsValid } from "../shared/zod-util";
import {
  AvyrefAvalanche,
  avyrefAvalanches,
  AvyrefChange,
  avyrefChanges,
  avyrefFilledFields,
  AvyrefFillSource,
  avyrefToGeodata,
  getAvyref,
  withAvyrefFilled,
} from "./avyref";
import { AvyrefFillDialogComponent } from "./avyref-fill-dialog.component";
import { IncidentReportGeocodeService } from "./incident-report-geocode.service";
import { IncidentReportMapService } from "./incident-report-map.service";
import * as IncidentModels from "./incident-report.model";
import { IncidentReport } from "./incident-report.model";

/** `Einsatzcode` of a "Leitstelle Tirol" dispatch report → person involvement. */
const PERSON_INVOLVEMENT_BY_EINSATZCODE: Record<string, IncidentReport["personInvolvement"]> = {
  "ALP-LAW-NEG": "No",
  "ALP-LAW-UNKL": "Yes",
  "ALP-LAW-KLEIN": "Yes",
  "ALP-LAW-GROSS": "Yes",
  "ALP-LAW-FREI": "Yes",
};

/** Ids of the tabs the editor renders; mirrors the parent's tab list. */
export type IncidentReportTab =
  | "general"
  | "bulletin"
  | "avalanche"
  | "group"
  | "other-damages"
  | "analysis"
  | "attachments";

/**
 * Presentational editor for an incident report: renders the per-tab forms, the
 * location map and the group/victim sub-editors, operating purely on the
 * two-way bound {@link incidentReport} signal. It performs no server I/O — the
 * wrapping {@link IncidentReportComponent} owns loading, saving and attachments.
 */
@Component({
  selector: "app-incident-report-editor",
  templateUrl: "incident-report-editor.component.html",
  standalone: true,
  imports: [
    TranslatePipe,
    ZodSchemaFormComponent,
    AccordionModule,
    BsDropdownModule,
    AvalancheProblemIconsComponent,
    AspectsComponent,
    DangerRatingComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [GeocodingService, IncidentReportMapService, IncidentReportGeocodeService, DatePipe],
})
export class IncidentReportEditorComponent implements OnInit {
  readonly mapService = inject(IncidentReportMapService);
  private geocodeService = inject(IncidentReportGeocodeService);
  private translateService = inject(TranslateService);
  private authenticationService = inject(AuthenticationService);
  private bulletinsService = inject(BulletinsService);
  private datePipe = inject(DatePipe);
  private modalService = inject(BsModalService);

  readonly incidentReport = model.required<IncidentReport>();
  readonly disabled = input<boolean>(false);
  readonly displayMode = input<DisplayMode>(DisplayMode.Edit);
  readonly activeTab = input<IncidentReportTab>("general");

  readonly IncidentModels = IncidentModels;
  readonly DisplayMode = DisplayMode;
  readonly labelI18n = "incidentReport.#";
  readonly helpI18n = "incidentReportHelp.#";

  // The general-information form is split into two sections around the location map: the fields
  // above (the location fields) and everything else below.
  private static readonly LOCATION_FIELDS = {
    sourceOfInformation: true,
    dateTime: true,
    timeAccuracy: true,
    location: true,
  } as const;
  readonly GeneralInformationLocationSchema = IncidentModels.GeneralInformationSchema.pick(
    IncidentReportEditorComponent.LOCATION_FIELDS,
  );
  readonly GeneralInformationRestSchema = IncidentModels.GeneralInformationSchema.omit(
    IncidentReportEditorComponent.LOCATION_FIELDS,
  );
  readonly PersonInvolvementSchema = IncidentModels.IncidentReportSchema.pick({ personInvolvement: true });
  readonly InvolvementsWithoutCommentSchema = IncidentModels.InvolvementsFatalitiesBurialsSchema.omit({
    involvementsFatalitiesBurialsComment: true,
  });
  readonly InvolvementsCommentSchema = IncidentModels.InvolvementsFatalitiesBurialsSchema.pick({
    involvementsFatalitiesBurialsComment: true,
  });
  readonly BulletinInformationWithoutCommentSchema = IncidentModels.BulletinInformationSchema.omit({
    bulletinInformationComment: true,
  });
  readonly BulletinInformationCommentSchema = IncidentModels.BulletinInformationSchema.pick({
    bulletinInformationComment: true,
  });

  activeGroupSubTab: "overview" | "groups" | "victims" = "overview";
  activeGroupIndex = 0;
  activeVictimIndex = 0;

  /** Result of the last CAAML bulletin fetch, shown as an inline alert next to the button. */
  readonly fetchBulletinResult = signal<{ type: "success" | "danger"; message: string } | null>(null);

  /** Danger ratings offered in the selection dialog when a bulletin has more than one. */
  readonly dangerRatingChoices = signal<DangerRating[]>([]);
  private readonly dangerRatingSelectionTemplate = viewChild.required<TemplateRef<unknown>>(
    "dangerRatingSelectionTemplate",
  );
  /** The open danger rating selection dialog and the resolver of its pending {@link selectDangerRating} promise. */
  private dangerRatingModal?: { modalRef: BsModalRef; resolve: (rating: DangerRating | undefined) => void };

  /** Avalanches georeferenced in avyref on the report's attachments, to fill the geodata from. */
  readonly avyrefAvalanches = computed(() => avyrefAvalanches(this.incidentReport().attachments));

  /**
   * Hints below the fields that still hold the value filled from avyref: when, and from which attachment's
   * avalanche. Left out of the public preview.
   */
  readonly avyrefHints = computed<Record<string, { text: string; icon: string }>>(() => {
    if (this.displayMode() === DisplayMode.Public) return {};
    const report = this.incidentReport();
    const lang = this.translateService.currentLang() ?? undefined;
    return Object.fromEntries(
      Object.entries(avyrefFilledFields(report)).map(([key, source]) => [
        key,
        {
          icon: "icon-avyref",
          text: this.translateService.instant("incidentReportUI.avyrefFilledHint", {
            date: this.datePipe.transform(source.filledAt, "medium", undefined, lang),
            source: this.avyrefSourceLabel(source, report),
          }),
        },
      ]),
    );
  });

  /** Report id the geocoder's last point was last seeded for (see constructor). */
  private geocodeSeededForId: string | null = null;

  /** True for any read-only preview mode; mirrors the parent's display mode. */
  get displayOnly(): boolean {
    return !isEditableDisplayMode(this.displayMode());
  }

  /** True in {@link DisplayMode.EditMostRelevant}: hides group/victim management, keeping only the `personInvolvement` selection. */
  get isMostRelevantMode(): boolean {
    return this.displayMode() === DisplayMode.EditMostRelevant;
  }

  constructor() {
    // (Re-)initialise and fit the map whenever the location tab becomes active;
    // the map element only exists in the DOM while that tab is rendered.
    effect(() => {
      if (this.activeTab() === "general") {
        setTimeout(() => this.mapService.initLocationMap(), 50);
      }
    });
    // The group/victim sub-tabs are unreachable in "most relevant" mode; reset off
    // them so a stale selection from Edit mode doesn't linger when switching modes.
    effect(() => {
      if (this.isMostRelevantMode) {
        this.activeGroupSubTab = "overview";
      }
    });
    // Seed the geocoder's last point when a persisted report first appears so
    // that editing other location fields does not spuriously re-trigger a
    // reverse-geocode of the loaded coordinates.
    effect(() => {
      const report = this.incidentReport();
      if (report.id && report.id !== this.geocodeSeededForId) {
        this.geocodeSeededForId = report.id;
        this.geocodeService.setLastPoint(report.latitude, report.longitude);
      }
    });
  }

  ngOnInit() {
    this.geocodeService.init({ incidentReport: this.incidentReport });
    this.mapService.init({
      incidentReport: this.incidentReport,
      disabled: () => this.disabled(),
      isActive: () => this.activeTab() === "general",
      onPointChange: (lat, lng) => this.geocodeService.reverseGeocode(lat, lng),
    });
  }

  onLocationFormChange(updatedReport: IncidentReport) {
    const prev = this.incidentReport();
    this.incidentReport.set({ ...updatedReport });
    this.mapService.drawOnMap();
    this.geocodeService.reverseGeocodeIfChanged(updatedReport.latitude, updatedReport.longitude);
    if (updatedReport.generalInformationComment !== prev.generalInformationComment) {
      this.parseGeneralInformationComment();
    }
  }

  /**
   * Pre-fills empty fields from a "Leitstelle Tirol" dispatch report pasted into the
   * general-information comment (same extraction as the observation editor).
   */
  private parseGeneralInformationComment() {
    const report = this.incidentReport();
    const parsed = parseLeitstelleTirol(report.generalInformationComment ?? "");
    const patch: Partial<IncidentReport> = {};

    const sources = report.sourceOfInformation ?? [];
    if (parsed.isDispatchReport && !sources.includes("DispatchCentre")) {
      patch.sourceOfInformation = [...sources, "DispatchCentre"];
    }

    const personInvolvement = PERSON_INVOLVEMENT_BY_EINSATZCODE[parsed.code];
    if (personInvolvement) patch.personInvolvement = personInvolvement;

    if (!report.location && parsed.locationName) patch.location = parsed.locationName;

    if (report.latitude == null && report.longitude == null && parsed.latLng) {
      patch.latitude = parsed.latLng.lat;
      patch.longitude = parsed.latLng.lng;
    }

    if (!Object.keys(patch).length) return;
    this.incidentReport.update((r) => ({ ...r, ...patch }));
    if (patch.latitude != null && patch.longitude != null) {
      this.mapService.drawOnMap();
      this.geocodeService.reverseGeocodeIfChanged(patch.latitude, patch.longitude);
    }
  }

  /** The label of an avalanche in the "Fill from avyref" menu: file name, type and name. */
  avyrefAvalancheLabel(avalanche: AvyrefAvalanche): string {
    const type = this.translateService.instant(`incidentReportUI.avyrefType.${avalanche.type}`);
    return [avalanche.attachment.fileName, type, avalanche.name].filter(Boolean).join(" · ");
  }

  /** The label of the avalanche a field was filled from, like {@link avyrefAvalancheLabel}. */
  private avyrefSourceLabel(source: AvyrefFillSource, report: IncidentReport): string {
    const attachment = source.attachmentId ? report.attachments?.find((a) => a.id === source.attachmentId) : undefined;
    const fileName = attachment?.fileName || source.fileName;
    const type = this.translateService.instant(`incidentReportUI.avyrefType.${source.avalancheType}`);
    return [fileName, type, source.avalancheName].filter(Boolean).join(" · ");
  }

  /**
   * Fills the line with the crown and the polygon with the whole avalanche from avyref, the point with
   * the middle of the crown, and the start zone's aspect, elevation and incline, the deposit elevation,
   * the slab and deposit widths, the avalanche length and size from its terrain metrics. Empty fields
   * are filled right away; if any of them would overwrite a value of the report, a dialog shows the
   * differences and lets the user choose which values to take over. Every filled field is recorded in the
   * report's `customData.avyrefFilled` with the attachment and the time, which the form shows as a hint.
   */
  fillFromAvyref(avalanche: AvyrefAvalanche) {
    const fc = getAvyref(avalanche.attachment);
    const geodata = fc ? avyrefToGeodata(fc, avalanche.avalancheId) : { fields: {} };
    if (!geodata.line && !geodata.polygon && !geodata.midpoint && !Object.keys(geodata.fields).length) {
      alert(this.translateService.instant("incidentReportUI.fillFromAvyrefNothing"));
      return;
    }
    const changes = avyrefChanges(this.incidentReport(), geodata);
    if (!changes.length) {
      alert(this.translateService.instant("incidentReportUI.fillFromAvyrefUpToDate"));
      return;
    }
    if (!changes.some((c) => c.current !== undefined)) {
      this.applyAvyrefChanges(changes, avalanche);
      return;
    }
    this.modalService.show(AvyrefFillDialogComponent, {
      class: "modal-xl modal-dialog-scrollable",
      initialState: {
        changes,
        source: this.avyrefAvalancheLabel(avalanche),
        onApply: (selected: AvyrefChange[]) => this.applyAvyrefChanges(selected, avalanche),
      },
    });
  }

  private applyAvyrefChanges(changes: AvyrefChange[], avalanche: AvyrefAvalanche) {
    const patch = Object.assign({}, ...changes.map((c) => c.patch)) as Partial<IncidentReport>;
    this.incidentReport.update((report) => withAvyrefFilled(report, patch, avalanche, new Date()));
    // Country, region, municipality and avalanche region follow the point, as after a map click.
    if (patch.latitude != null && patch.longitude != null) {
      this.geocodeService.reverseGeocode(patch.latitude, patch.longitude);
    }
    this.mapService.drawOnMap(true);
  }

  get involvementsFatalitiesBurials() {
    return {
      ...IncidentModels.computeInvolvementsFatalitiesBurials(this.incidentReport()),
      involvementsFatalitiesBurialsComment:
        this.incidentReport().involvementsFatalitiesBurials?.involvementsFatalitiesBurialsComment,
    };
  }

  onInvolvementsCommentChange(val: IncidentModels.InvolvementsFatalitiesBurials) {
    const report = this.incidentReport();
    this.incidentReport.set({
      ...report,
      involvementsFatalitiesBurials: {
        ...this.involvementsFatalitiesBurials,
        involvementsFatalitiesBurialsComment: val.involvementsFatalitiesBurialsComment,
      },
    });
  }

  newGroupInformation() {
    const anonymousGroupIdentifier = this.translateService.instant("incidentReportUI.groupName", {
      name: Math.random(),
    });
    const groupInformation = {
      id: crypto.randomUUID(),
      anonymousGroupIdentifier: anonymousGroupIdentifier,
    } as IncidentModels.GroupInformation;
    const report = this.incidentReport();
    const groups = [...(report.groupInformation ?? []), groupInformation];
    this.incidentReport.set({ ...report, groupInformation: groups });
    this.activeGroupIndex = groups.length - 1;
  }

  removeGroupInformation(index: number) {
    if (index === 0) return;
    const message = this.translateService.instant("incidentReportUI.dropGroup", { number: index + 1 });
    if (!confirm(message)) return;
    const report = this.incidentReport();
    const groups = (report.groupInformation ?? []).filter((_, i) => i !== index);
    this.incidentReport.set({ ...report, groupInformation: groups });
    if (this.activeGroupIndex >= groups.length) {
      this.activeGroupIndex = groups.length - 1;
    }
  }

  updateGroupInformation(index: number, updatedGroup: IncidentModels.GroupInformation) {
    const report = this.incidentReport();
    const groups = (report.groupInformation ?? []).map((g, i) => (i === index ? updatedGroup : g));
    this.incidentReport.set({ ...report, groupInformation: groups });
  }

  isGroupValid(group: IncidentModels.GroupInformation): boolean {
    return isVisibleFieldsValid(IncidentModels.GroupInformationSchema, group as Record<string, unknown>);
  }

  newVictimInformation() {
    const anonymousVictimIdentifier = this.translateService.instant("incidentReportUI.victimName", {
      name: Math.random(),
    });
    const victimInformation = {
      id: crypto.randomUUID(),
      anonymousVictimIdentifier,
    } as IncidentModels.VictimInformation;
    const report = this.incidentReport();
    const victims = [...(report.victimInformation ?? []), victimInformation];
    this.incidentReport.set({ ...report, victimInformation: victims });
    this.activeVictimIndex = victims.length - 1;
  }

  removeVictimInformation(index: number) {
    const message = this.translateService.instant("incidentReportUI.dropVictim", { number: index + 1 });
    if (!confirm(message)) return;
    const report = this.incidentReport();
    const victims = (report.victimInformation ?? []).filter((_, i) => i !== index);
    this.incidentReport.set({ ...report, victimInformation: victims });
    if (this.activeVictimIndex >= victims.length) {
      this.activeVictimIndex = Math.max(0, victims.length - 1);
    }
  }

  updateVictimInformation(index: number, updatedVictim: IncidentModels.VictimInformation) {
    const report = this.incidentReport();
    const victims = (report.victimInformation ?? []).map((v, i) => (i === index ? updatedVictim : v));
    this.incidentReport.set({ ...report, victimInformation: victims });
  }

  isVictimValid(victim: IncidentModels.VictimInformation): boolean {
    return isVisibleFieldsValid(IncidentModels.VictimInformationSchema, victim as Record<string, unknown>);
  }

  get groupIdentifierOptions(): Record<string, { value: string; label: string }[]> {
    const groups = this.incidentReport().groupInformation ?? [];
    return {
      groupId: groups
        .filter((g): g is IncidentModels.GroupInformation & { id: string } => !!g.id)
        .map((g) => ({ value: g.id, label: g.anonymousGroupIdentifier ?? g.id })),
    };
  }

  // Accordion open state per avalanche problem, keyed by object identity so it survives
  // reordering/removal of other entries without needing a synthetic id on the model.
  private readonly avalancheProblemOpenState = new Map<IncidentModels.AvalancheProblem, boolean>();

  isAvalancheProblemOpen(p: IncidentModels.AvalancheProblem): boolean {
    return this.avalancheProblemOpenState.get(p) ?? true;
  }

  setAvalancheProblemOpen(p: IncidentModels.AvalancheProblem, isOpen: boolean) {
    this.avalancheProblemOpenState.set(p, isOpen);
  }

  addAvalancheProblem() {
    this.incidentReport().avalancheProblems.push({});
  }

  removeAvalancheProblem(p: IncidentModels.AvalancheProblem, index: number) {
    const message = this.translateService.instant("incidentReportUI.dropAvalancheProblem", { number: index + 1 });
    if (!confirm(message)) return;
    this.incidentReport().avalancheProblems = this.incidentReport().avalancheProblems.filter((p0) => p0 !== p);
    this.avalancheProblemOpenState.delete(p);
  }

  updateAvalancheProblem(p: IncidentModels.AvalancheProblem, changes: IncidentModels.AvalancheProblem) {
    // The form updates immutably and emits a fresh object; fold those changes back into the array
    // item so the edit is not lost. Mutating in place keeps its identity, matching add/remove above.
    Object.assign(p, changes);
  }

  async fetchPublishedBulletin() {
    const incidentReport = this.incidentReport();
    const activeRegion = this.authenticationService.getActiveRegionId();
    const incidentInstant = Temporal.Instant.fromEpochMilliseconds(incidentReport.dateTime.getTime());
    const lang = this.translateService.currentLang() as AlbinaLanguage;
    const bulletin: Bulletin | undefined = await firstValueFrom(
      this.bulletinsService.loadBulletinsForDate(incidentInstant, [activeRegion], lang),
    )
      .then((bulletins) => bulletins.find((b) => b.regions?.some((r) => r.regionID === incidentReport.avalancheRegion)))
      .catch((error) => {
        console.warn("Failed to fetch published bulletin for incident", { error, incidentReport });
        return undefined;
      });
    if (!bulletin) {
      this.fetchBulletinResult.set({
        type: "danger",
        message: this.translateService.instant("incidentReportUI.fetchPublishedBulletinError", {
          region: incidentReport.avalancheRegion,
          date: this.datePipe.transform(
            incidentReport.dateTime,
            "mediumDate",
            undefined,
            this.translateService.currentLang() ?? undefined,
          ),
        }),
      });
      return;
    }
    console.info("Obtained bulletin for incident", { bulletin, incidentReport });
    const dangerRatings = bulletin.dangerRatings ?? [];
    const dangerRating = dangerRatings.length > 1 ? await this.selectDangerRating(dangerRatings) : dangerRatings[0];
    if (dangerRatings.length > 1 && !dangerRating) {
      // dialog dismissed: leave the incident report unchanged
      return;
    }
    this.incidentReport.update((incidentReport) => ({
      ...incidentReport,
      publicAvalancheWarningService: bulletin.source?.provider?.name,
      publicAvalancheWarningServiceOutside: false,
      dangerRating: dangerRating?.mainValue,
      dangerPattern: IncidentModels.IncidentReportSchema.shape.dangerPattern.parse(
        bulletin.customData?.LWD_Tyrol?.dangerPatterns?.map((p: string) => p.toLowerCase()) ?? [],
      ),
      avalancheProblems: (bulletin.avalancheProblems ?? []).map((p) =>
        IncidentModels.AvalancheProblemSchema.parse({
          aspects: p.aspects,
          avalancheSize: [
            undefined,
            AvalancheSize.small,
            AvalancheSize.medium,
            AvalancheSize.large,
            AvalancheSize.very_large,
            AvalancheSize.extreme,
          ][p.avalancheSize],
          elevationLowerBound: p.elevation?.lowerBound,
          elevationUpperBound: p.elevation?.upperBound,
          frequency: p.frequency,
          problemType: p.problemType,
          snowpackStability: p.snowpackStability,
        } satisfies IncidentModels.AvalancheProblem),
      ),
    }));
    const region = bulletin.regions?.find((r) => r.regionID === incidentReport.avalancheRegion);
    this.fetchBulletinResult.set({
      type: "success",
      message: this.translateService.instant("incidentReportUI.fetchPublishedBulletinSuccess", {
        count: this.incidentReport().avalancheProblems.length,
        region: region?.name ?? region?.regionID ?? incidentReport.avalancheRegion,
        date: [bulletin.validTime?.startTime, bulletin.validTime?.endTime]
          .map((d) => this.datePipe.transform(d, "medium", undefined, this.translateService.currentLang() ?? undefined))
          .join(" – "),
      }),
    });
  }

  /**
   * Opens a dialog listing all danger ratings of a bulletin and resolves with the one the user
   * picked, or `undefined` if the dialog was dismissed.
   */
  private selectDangerRating(dangerRatings: DangerRating[]): Promise<DangerRating | undefined> {
    this.dangerRatingChoices.set(dangerRatings);
    return new Promise((resolve) => {
      const modalRef = this.modalService.show(this.dangerRatingSelectionTemplate(), {
        class: "modal-lg incident-danger-rating-modal",
      });
      this.dangerRatingModal = { modalRef, resolve };
      // dismissed via backdrop click, ESC, close or cancel button → no selection
      modalRef.onHidden?.subscribe(() => this.chooseDangerRating(undefined));
    });
  }

  chooseDangerRating(rating: DangerRating | undefined) {
    const dialog = this.dangerRatingModal;
    if (!dialog) return;
    this.dangerRatingModal = undefined;
    dialog.modalRef.hide();
    dialog.resolve(rating);
  }

  /** Formats a CAAML elevation bound (`"treeline"` or metres) for display. */
  formatElevationBound(bound: string): string {
    return bound === "treeline" ? this.translateService.instant("elevation.treeline") : `${bound} m`;
  }
}
