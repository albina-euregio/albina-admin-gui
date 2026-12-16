import { DatePipe } from "@angular/common";
import {
  Component,
  HostListener,
  inject,
  input,
  OnInit,
  output,
  signal,
  TemplateRef,
  viewChild,
  ChangeDetectionStrategy,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
// For iframe
import { DomSanitizer, SafeUrl } from "@angular/platform-browser";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { BulletinDaytimeDescriptionModel } from "app/models/bulletin-daytime-description.model";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { BsDropdownModule } from "ngx-bootstrap/dropdown";
import { BsModalRef, BsModalService } from "ngx-bootstrap/modal";

import { environment } from "../../environments/environment";
import * as Enums from "../enums/enums";
import { AvalancheProblemModel } from "../models/avalanche-problem.model";
// models
import { BulletinPhotoSchema } from "../models/bulletin-photo.model";
import { BulletinModel } from "../models/bulletin.model";
import { convertLangTextsToJSON, LangTexts } from "../models/text.model";
import { AuthenticationService } from "../providers/authentication-service/authentication.service";
// services
import { AccordionGroupName, BulletinsService } from "../providers/bulletins-service/bulletins.service";
import { ConstantsService } from "../providers/constants-service/constants.service";
import { CopyService } from "../providers/copy-service/copy.service";
import { RegionsService } from "../providers/regions-service/regions.service";
import type { UndoOrRedo } from "../providers/undo-redo-service/undo-redo.service";
import { filterImageFiles, isImageFileDrag } from "../shared/image-files";
import { NgxMousetrapDirective } from "../shared/mousetrap-directive";
import { AvalanchePhotoComponent } from "./avalanche-photo.component";
import { AvalancheProblemComponent } from "./avalanche-problem.component";
import { BulletinTextComponent } from "./bulletin-text.component";

@Component({
  selector: "app-avalanche-bulletin",
  templateUrl: "avalanche-bulletin.component.html",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    BsDropdownModule,
    FormsModule,
    AccordionModule,
    AvalanchePhotoComponent,
    AvalancheProblemComponent,
    BulletinTextComponent,
    DatePipe,
    TranslatePipe,
    NgxMousetrapDirective,
  ],
})
export class AvalancheBulletinComponent implements OnInit {
  bulletinsService = inject(BulletinsService);
  private sanitizer = inject(DomSanitizer);
  authenticationService = inject(AuthenticationService);
  private modalService = inject(BsModalService);
  constantsService = inject(ConstantsService);
  regionsService = inject(RegionsService);
  copyService = inject(CopyService);
  translateService = inject(TranslateService);

  readonly bulletin = input<BulletinModel>(undefined);
  readonly comparedBulletin = input<BulletinModel>(undefined);
  /** Set by the parent from `CreateBulletinComponent.isDisabled()`. */
  readonly disabled = input<boolean>(undefined);
  readonly isCompactMapLayout = input<boolean>(undefined);
  readonly isBulletinSidebarVisible = input<boolean>(undefined);
  readonly isComparedBulletin = input<boolean>(undefined);

  readonly updateBulletinOnServerEvent = output<BulletinModel>();
  readonly changeAvalancheProblemEvent = output<string>();
  readonly deleteBulletinEvent = output<BulletinModel>();
  readonly editMicroRegionsEvent = output<BulletinModel>();
  readonly copyBulletinEvent = output<BulletinModel>();
  readonly deselectBulletinEvent = output<BulletinModel>();
  readonly toggleBulletinSidebarEvent = output<void>();
  readonly undoRedoEvent = output<UndoOrRedo>();

  dangerPattern: Enums.DangerPattern[] = Object.values(Enums.DangerPattern);
  tendency: Enums.Tendency[] = Object.values(Enums.Tendency);
  strategicMindset: Enums.StrategicMindset[] = Object.values(Enums.StrategicMindset);

  public accordionOpen: Partial<Record<AccordionGroupName, boolean>> = {};

  public catalogOfPhrasesModalRef: BsModalRef;
  public pmUrl: SafeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(environment.textcatUrl);
  public pmData: TextcatLegacyIn | undefined;
  readonly catalogOfPhrasesTemplate = viewChild<TemplateRef<unknown>>("catalogOfPhrasesTemplate");

  public removeDaytimeDependencyModalRef: BsModalRef;
  readonly removeDaytimeDependencyTemplate = viewChild<TemplateRef<unknown>>("removeDaytimeDependencyTemplate");

  public strategicMindsetModalRef: BsModalRef;
  readonly strategicMindsetTemplate = viewChild<TemplateRef<unknown>>("strategicMindsetTemplate");

  readonly avalanchePhotoComponent = viewChild(AvalanchePhotoComponent);
  /** Whether an image is dragged over the photos section (but not over an existing photo entry). */
  readonly photosSectionDragOver = signal(false);
  /** Whether an image is dragged anywhere over the page, to show where it can be dropped. */
  readonly imageDragInProgress = signal(false);
  private imageDragEndTimeout: ReturnType<typeof setTimeout> | undefined;

  public config = {
    animated: false,
    keyboard: true,
    class: "modal-md",
  };

  TextcatTextfield = Enums.TextcatTextfield;

  ngOnInit() {
    this.bulletinsService.accordionChanged$.subscribe(({ isOpen, groupName }) => {
      this.accordionOpen[groupName] = isOpen;
    });
  }

  updateBulletinOnServer() {
    this.updateBulletinOnServerEvent.emit(this.bulletin());
  }

  copyBulletin() {
    this.copyBulletinEvent.emit(this.bulletin());
  }

  deselectBulletin() {
    this.deselectBulletinEvent.emit(this.bulletin());
  }

  deleteBulletin() {
    this.deleteBulletinEvent.emit(this.bulletin());
  }

  editMicroRegions() {
    this.editMicroRegionsEvent.emit(this.bulletin());
  }

  setTendency(event: Event, tendency: Enums.Tendency) {
    event.stopPropagation();
    this.bulletin().tendency = tendency;
    this.updateBulletinOnServer();
  }

  toggleNoSnow(event: Event) {
    event.stopPropagation();

    const forenoon = this.bulletin().forenoon;
    const afternoon = this.bulletin().afternoon;

    if (this.isNoSnowSelected()) {
      forenoon.updateDangerRating();
      afternoon.updateDangerRating();
    } else {
      this.bulletin().hasDaytimeDependency = false;

      forenoon.hasElevationDependency = false;
      forenoon.elevation = undefined;
      forenoon.treeline = false;
      forenoon.dangerRatingAbove = Enums.DangerRating.no_snow;
      forenoon.dangerRatingBelow = Enums.DangerRating.no_snow;

      afternoon.hasElevationDependency = false;
      afternoon.elevation = undefined;
      afternoon.treeline = false;
      afternoon.dangerRatingAbove = Enums.DangerRating.no_snow;
      afternoon.dangerRatingBelow = Enums.DangerRating.no_snow;
    }

    this.updateBulletinOnServer();
  }

  isNoSnowSelected() {
    const forenoon = this.bulletin().forenoon;
    const afternoon = this.bulletin().afternoon;

    return (
      forenoon?.dangerRatingAbove === Enums.DangerRating.no_snow ||
      forenoon?.dangerRatingBelow === Enums.DangerRating.no_snow ||
      afternoon?.dangerRatingAbove === Enums.DangerRating.no_snow ||
      afternoon?.dangerRatingBelow === Enums.DangerRating.no_snow
    );
  }

  isTendency(tendency: Enums.Tendency) {
    return tendency === this.bulletin().tendency;
  }

  isTextfieldShown(textfield: keyof typeof Enums.TextcatTextfield): boolean {
    return this.authenticationService.isTextfieldShown(textfield, this.bulletin(), this.disabled());
  }

  /** The sidebar shows only the own region's general headline, so another region's is shown here. */
  isForeignGeneralHeadlineShown(): boolean {
    return !this.isCreator(this.bulletin()) && this.bulletin().generalHeadlineComment.some((t) => !!t.text);
  }

  isInternal(): boolean {
    const ownerRegion = this.bulletin().ownerRegion;
    return ownerRegion && this.authenticationService.isInternalRegion(ownerRegion);
  }

  showDialog(pmData: TextcatLegacyIn) {
    this.pmData = pmData;
    this.catalogOfPhrasesModalRef = this.modalService.show(this.catalogOfPhrasesTemplate(), {
      animated: false,
      keyboard: true,
      class: "modal-fullscreen",
    });
  }

  initCatalogOfPhrases($event: Event) {
    const iframe = $event.target as HTMLIFrameElement;
    iframe.contentWindow.postMessage(JSON.stringify(this.pmData), "*");
  }

  hideDialog() {
    this.catalogOfPhrasesModalRef?.hide();
    this.pmData = undefined;
  }

  showEditMicroRegionsButton(): boolean {
    return !this.isComparedBulletin() && this.isInternal() && this.bulletinsService.canWrite();
  }

  accordionChanged(isOpen: boolean, groupName: AccordionGroupName) {
    this.bulletinsService.emitAccordionChanged({ isOpen, groupName });
  }

  acceptSuggestions(event: Event) {
    event.stopPropagation();
    const suggested = new Array<string>();
    for (const region of this.bulletin().suggestedRegions) {
      if (region.startsWith(this.authenticationService.getActiveRegionId())) {
        this.bulletin().savedRegions.push(region);
      } else {
        suggested.push(region);
      }
    }
    this.bulletin().suggestedRegions = suggested;
    this.bulletin().addAdditionalAuthor(this.authenticationService.getCurrentAuthor().name);

    this.updateBulletinOnServer();
  }

  rejectSuggestions(event: Event) {
    event.stopPropagation();
    const suggested = new Array<string>();
    for (const region of this.bulletin().suggestedRegions) {
      if (!region.startsWith(this.authenticationService.getActiveRegionId())) {
        suggested.push(region);
      }
    }
    this.bulletin().suggestedRegions = suggested;

    this.updateBulletinOnServer();
  }

  isCreator(bulletin: BulletinModel): boolean {
    const ownerRegion = bulletin.ownerRegion;
    return ownerRegion !== undefined && ownerRegion?.startsWith(this.authenticationService.getActiveRegionId());
  }

  daytimeDependencyChanged(event, value) {
    event.stopPropagation();
    const bulletin = this.bulletin();
    if (this.bulletinsService.canWrite() && this.isCreator(bulletin)) {
      if (value) {
        bulletin.hasDaytimeDependency = value;

        bulletin.afternoon.dangerRatingAbove = bulletin.forenoon.dangerRatingAbove;
        const avalancheProblem1 = bulletin.forenoon.avalancheProblem1;
        if (avalancheProblem1) {
          bulletin.afternoon.avalancheProblem1 = new AvalancheProblemModel(avalancheProblem1);
        }
        const avalancheProblem2 = bulletin.forenoon.avalancheProblem2;
        if (avalancheProblem2) {
          bulletin.afternoon.avalancheProblem2 = new AvalancheProblemModel(avalancheProblem2);
        }
        const avalancheProblem3 = bulletin.forenoon.avalancheProblem3;
        if (avalancheProblem3) {
          bulletin.afternoon.avalancheProblem3 = new AvalancheProblemModel(avalancheProblem3);
        }
        const avalancheProblem4 = bulletin.forenoon.avalancheProblem4;
        if (avalancheProblem4) {
          bulletin.afternoon.avalancheProblem4 = new AvalancheProblemModel(avalancheProblem4);
        }
        const avalancheProblem5 = bulletin.forenoon.avalancheProblem5;
        if (avalancheProblem5) {
          bulletin.afternoon.avalancheProblem5 = new AvalancheProblemModel(avalancheProblem5);
        }
        if (bulletin.forenoon.hasElevationDependency) {
          bulletin.afternoon.hasElevationDependency = true;
          bulletin.afternoon.dangerRatingBelow = bulletin.forenoon.dangerRatingBelow;
        }
        bulletin.forenoon.updateDangerRating();
        bulletin.afternoon.updateDangerRating();

        this.updateBulletinOnServer();
      } else {
        this.openRemoveDaytimeDependencyModal(this.removeDaytimeDependencyTemplate());
      }
    }
  }

  hasSuggestions(bulletin: BulletinModel): boolean {
    for (const region of bulletin.suggestedRegions) {
      if (region.startsWith(this.authenticationService.getActiveRegionId())) {
        return true;
      }
    }
    return false;
  }

  @HostListener("window:message", ["$event"])
  getText(e0: Event) {
    const e = e0 as MessageEvent;
    e.preventDefault();
    if (
      e.data?.type !== "webpackInvalid" &&
      e.data?.type !== "webpackOk" &&
      e.data?.source !== "react-devtools-content-script"
    ) {
      let pmData: TextcatLegacyOut;
      try {
        pmData = JSON.parse(e.data) as TextcatLegacyOut;
      } catch {
        return;
      }

      if (pmData.textDef === undefined || pmData.textDef === "") {
        this.bulletin()[`${pmData.textField}Textcat`] = "";
        this.bulletin()[`${pmData.textField}`] = [];
      } else {
        this.bulletin()[`${pmData.textField}Textcat`] = pmData.textDef;
        this.bulletin()[`${pmData.textField}`] = convertLangTextsToJSON(convertTextcatToLangTexts(pmData));
      }
      this.hideDialog();
      this.updateBulletinOnServer();
    }
  }

  createAvalancheProblem(isAfternoon: boolean) {
    let daytime: BulletinDaytimeDescriptionModel;
    if (isAfternoon) {
      this.accordionOpen.avalancheProblemAfternoon = true;
      daytime = this.bulletin().afternoon;
    } else {
      this.accordionOpen.avalancheProblemForenoon = true;
      daytime = this.bulletin().forenoon;
    }
    let lastAvalancheProblem = daytime.avalancheProblem1;
    let count = 1;
    while (lastAvalancheProblem !== undefined) {
      count += 1;
      switch (count) {
        case 2:
          lastAvalancheProblem = daytime.avalancheProblem2;
          break;
        case 3:
          lastAvalancheProblem = daytime.avalancheProblem3;
          break;
        case 4:
          lastAvalancheProblem = daytime.avalancheProblem4;
          break;
        case 5:
          lastAvalancheProblem = daytime.avalancheProblem5;
          break;
        default:
          break;
      }
      if (count > 5) {
        break;
      }
    }
    daytime.isAvalancheProblemOpen = Array(5).fill(false);
    switch (count) {
      case 1:
        daytime.avalancheProblem1 = AvalancheProblemModel.parse({});
        daytime.isAvalancheProblemOpen[0] = true;
        break;
      case 2:
        daytime.avalancheProblem2 = AvalancheProblemModel.parse({});
        daytime.isAvalancheProblemOpen[1] = true;
        break;
      case 3:
        daytime.avalancheProblem3 = AvalancheProblemModel.parse({});
        daytime.isAvalancheProblemOpen[2] = true;
        break;
      case 4:
        daytime.avalancheProblem4 = AvalancheProblemModel.parse({});
        daytime.isAvalancheProblemOpen[3] = true;
        break;
      case 5:
        daytime.avalancheProblem5 = AvalancheProblemModel.parse({});
        daytime.isAvalancheProblemOpen[4] = true;
        break;
      default:
        break;
    }
    this.updateBulletinOnServer();
  }

  hasFiveAvalancheProblems(isAfternoon: boolean) {
    const daytime = isAfternoon ? this.bulletin().afternoon : this.bulletin().forenoon;
    return daytime.avalancheProblem5 !== undefined;
  }

  createAvalanchePhoto() {
    const newPhoto = BulletinPhotoSchema.parse({ url: "", $accordionOpen: true });
    this.bulletin().photos.push(newPhoto);
    this.accordionOpen.photos = true;
    this.updateBulletinOnServer();
    return newPhoto;
  }

  canDropPhotos(): boolean {
    return !this.disabled() && this.isCreator(this.bulletin());
  }

  /**
   * `dragover` fires continuously (every few ms) while dragging over the page, so the drag is considered
   * over once it stops firing. This is more reliable than counting `dragenter`/`dragleave`, which
   * gets out of sync for files dragged in from outside the browser.
   */
  @HostListener("document:dragover", ["$event"])
  onDocumentDragOver(event: DragEvent) {
    if (!this.canDropPhotos() || !isImageFileDrag(event)) {
      return;
    }
    if (!event.defaultPrevented) {
      // not over a drop target: a missed drop would make the browser open the image instead of the editor
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    }
    this.imageDragInProgress.set(true);
    clearTimeout(this.imageDragEndTimeout);
    this.imageDragEndTimeout = setTimeout(() => this.imageDragInProgress.set(false), 200);
  }

  @HostListener("document:drop", ["$event"])
  onDocumentDrop(event: DragEvent) {
    if (this.canDropPhotos() && isImageFileDrag(event)) {
      event.preventDefault();
    }
    clearTimeout(this.imageDragEndTimeout);
    this.imageDragInProgress.set(false);
  }

  onPhotosSectionDragOver(event: DragEvent) {
    // defaultPrevented: an existing photo entry (AvalanchePhotoComponent) already handles the drag
    if (event.defaultPrevented || !this.canDropPhotos() || !isImageFileDrag(event)) {
      this.photosSectionDragOver.set(false);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    this.photosSectionDragOver.set(true);
  }

  onPhotosSectionDragLeave(event: DragEvent) {
    // dragleave also fires when moving onto a child element of the section
    const target = event.currentTarget as HTMLElement;
    if (!target.contains(event.relatedTarget as Node)) {
      this.photosSectionDragOver.set(false);
    }
  }

  onPhotosSectionDrop(event: DragEvent) {
    this.photosSectionDragOver.set(false);
    if (event.defaultPrevented || !this.canDropPhotos()) {
      return;
    }
    event.preventDefault();
    this.addPhotosFromFiles(filterImageFiles(event.dataTransfer?.files));
  }

  onPhotosDropAreaFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = filterImageFiles(input.files);
    input.value = "";
    if (this.canDropPhotos()) {
      this.addPhotosFromFiles(files);
    }
  }

  /** Creates a new photo entry for each file and uploads it. */
  private addPhotosFromFiles(files: File[]) {
    for (const file of files) {
      const photo = this.createAvalanchePhoto();
      this.avalanchePhotoComponent().uploadPhoto(photo, file);
    }
  }

  getRegionNames(bulletin): string {
    const regionNames = bulletin.savedRegions.map((regionCode) => this.regionsService.getRegionName(regionCode));
    return regionNames.join(", ");
  }

  openRemoveDaytimeDependencyModal(template: TemplateRef<unknown>) {
    this.removeDaytimeDependencyModalRef = this.modalService.show(template, this.config);
  }

  removeDaytimeDependencyModalConfirm(event, earlier: boolean): void {
    event.stopPropagation();
    this.removeDaytimeDependencyModalRef.hide();
    this.bulletin().hasDaytimeDependency = false;

    const bulletin = this.bulletin();
    if (!earlier) {
      const bulletin = this.bulletin();
      this.bulletin().forenoon.dangerRatingAbove = bulletin.afternoon.dangerRatingAbove;
      bulletin.forenoon.avalancheProblem1 = bulletin.afternoon.avalancheProblem1;
      bulletin.forenoon.avalancheProblem2 = bulletin.afternoon.avalancheProblem2;
      bulletin.forenoon.avalancheProblem3 = bulletin.afternoon.avalancheProblem3;
      bulletin.forenoon.avalancheProblem4 = bulletin.afternoon.avalancheProblem4;
      bulletin.forenoon.avalancheProblem5 = bulletin.afternoon.avalancheProblem5;
      bulletin.forenoon.hasElevationDependency = bulletin.afternoon.hasElevationDependency;
      bulletin.forenoon.dangerRatingBelow = bulletin.afternoon.dangerRatingBelow;
    }
    bulletin.afternoon.dangerRatingAbove = Enums.DangerRating.missing;
    bulletin.afternoon.avalancheProblem1 = undefined;
    bulletin.afternoon.avalancheProblem2 = undefined;
    bulletin.afternoon.avalancheProblem3 = undefined;
    bulletin.afternoon.avalancheProblem4 = undefined;
    bulletin.afternoon.avalancheProblem5 = undefined;
    bulletin.afternoon.hasElevationDependency = false;
    bulletin.afternoon.dangerRatingBelow = Enums.DangerRating.missing;

    bulletin.forenoon.updateDangerRating();
    bulletin.afternoon.updateDangerRating();

    this.updateBulletinOnServer();
  }

  removeDaytimeDependencyModalDecline(): void {
    this.removeDaytimeDependencyModalRef.hide();
  }

  openStrategicMindsetInfoModal(template: TemplateRef<unknown>) {
    this.strategicMindsetModalRef = this.modalService.show(template, {
      animated: false,
      keyboard: true,
      class: "modal-xl",
    });
  }

  closeStrategicMindsetInfoModal(): void {
    this.strategicMindsetModalRef.hide();
  }

  toggleBulletinSidebar() {
    this.toggleBulletinSidebarEvent.emit();
  }
}

// alias pmData, alias inputDef
export interface TextcatLegacyIn {
  textDef: string;
  textField: Enums.TextcatTextfield;
  currentLang: string;
  region: string;
}

// alias pmData, alias outputText
interface TextcatLegacyOut {
  textDef: string;
  textField: Enums.TextcatTextfield;
  textDe: string;
  textDe_AT: string;
  textDe_CH: string;
  textIt: string;
  textEn: string;
  textEs: string;
  textFr: string;
  textCa: string;
  textOc: string;
  textSl: string;
}

function convertTextcatToLangTexts(pmData: TextcatLegacyOut): LangTexts {
  return {
    it: pmData.textIt,
    de: pmData.textDe_AT || pmData.textDe,
    en: pmData.textEn,
    fr: pmData.textFr,
    es: pmData.textEs,
    ca: pmData.textCa,
    oc: pmData.textOc,
    sl: pmData.textSl,
  };
}
