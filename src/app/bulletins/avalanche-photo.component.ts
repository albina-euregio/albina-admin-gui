import { Component, inject, input, output, signal, ChangeDetectionStrategy } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { BulletinsService } from "app/providers/bulletins-service/bulletins.service";
import { RegionsService } from "app/providers/regions-service/regions.service";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { from, switchMap } from "rxjs";

import { BulletinPhotoModel } from "../models/bulletin-photo.model";
import { BulletinModel } from "../models/bulletin.model";
import { AvalanchePhotoDetailComponent } from "./avalanche-photo-detail.component";
import { prefillPhotoFromFile } from "./avalanche-photo-filename";
import { AvalanchePhotoPreviewComponent } from "./avalanche-photo-preview.component";

type PhotoUploadState = "uploading" | "failed";

/** Whether the drag contains at least one image file (file names are not available before the drop). */
export function isImageFileDrag(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.items ?? []).some(
    (item) => item.kind === "file" && item.type.startsWith("image/"),
  );
}

export function getDroppedImageFiles(event: DragEvent): File[] {
  return Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith("image/"));
}

@Component({
  selector: "app-avalanche-photo",
  templateUrl: "avalanche-photo.component.html",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [AccordionModule, FormsModule, AvalanchePhotoPreviewComponent, AvalanchePhotoDetailComponent],
})
export class AvalanchePhotoComponent {
  bulletinsService = inject(BulletinsService);
  regionsService = inject(RegionsService);

  readonly bulletin = input<BulletinModel>(undefined);
  /** Set by the parent from `CreateBulletinComponent.isDisabled()`. */
  readonly disabled = input<boolean>(undefined);
  readonly updateBulletinOnServer = output();

  /** Photo entry an image is currently dragged over, for highlighting. */
  readonly dragOverPhoto = signal<BulletinPhotoModel | undefined>(undefined);
  /** Kept per photo so an upload can start before the photo's entry is rendered. */
  private readonly uploadStates = signal(new Map<BulletinPhotoModel, PhotoUploadState>());

  isUploading(photo: BulletinPhotoModel): boolean {
    return this.uploadStates().get(photo) === "uploading";
  }

  hasUploadFailed(photo: BulletinPhotoModel): boolean {
    return this.uploadStates().get(photo) === "failed";
  }

  /** Used by the file picker, by dropping onto an entry and by dropping onto the photos section. */
  uploadPhoto(photo: BulletinPhotoModel, file: File) {
    if (this.disabled() || this.isUploading(photo)) {
      return;
    }
    this.setUploadState(photo, "uploading");
    const prefill = prefillPhotoFromFile(photo, file, {
      selectable: this.bulletin().getAllRegions(),
      names: [this.regionsService.getRegionNames("de"), this.regionsService.getRegionNames()],
    });
    // the prefilled fields are saved together with the uploaded photo's URL
    from(prefill)
      .pipe(switchMap(() => this.bulletinsService.uploadPhoto(file)))
      .subscribe({
        next: (uploaded) => {
          this.setUploadState(photo, undefined);
          photo.url = uploaded.url;
          this.updateBulletinOnServer.emit();
        },
        error: (error) => {
          console.error("Failed to upload avalanche photo", error);
          this.setUploadState(photo, "failed");
        },
      });
  }

  private setUploadState(photo: BulletinPhotoModel, state: PhotoUploadState | undefined) {
    this.uploadStates.update((states) => {
      const next = new Map(states);
      if (state) {
        next.set(photo, state);
      } else {
        next.delete(photo);
      }
      return next;
    });
  }

  onPhotoDragOver(event: DragEvent, photo: BulletinPhotoModel) {
    if (this.disabled() || !isImageFileDrag(event)) {
      return;
    }
    // preventDefault marks the entry as a valid drop target; the photos section
    // (AvalancheBulletinComponent) checks defaultPrevented to not handle it as well
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    this.dragOverPhoto.set(photo);
  }

  onPhotoDragLeave(event: DragEvent, photo: BulletinPhotoModel) {
    // dragleave also fires when moving onto a child element of the entry
    const target = event.currentTarget as HTMLElement;
    if (target.contains(event.relatedTarget as Node)) {
      return;
    }
    if (this.dragOverPhoto() === photo) {
      this.dragOverPhoto.set(undefined);
    }
  }

  onPhotoDrop(event: DragEvent, photo: BulletinPhotoModel) {
    this.dragOverPhoto.set(undefined);
    if (this.disabled()) {
      return;
    }
    event.preventDefault();
    const [file] = getDroppedImageFiles(event);
    if (file) {
      this.uploadPhoto(photo, file);
    }
  }

  deletePhoto(photo: BulletinPhotoModel) {
    const photoIndex = this.bulletin().photos.indexOf(photo);
    if (photoIndex !== -1) {
      this.bulletin().photos.splice(photoIndex, 1);
      this.setUploadState(photo, undefined);
      this.updateBulletinOnServer.emit();
    }
  }
}
