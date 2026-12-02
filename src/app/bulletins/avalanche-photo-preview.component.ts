import { Component, inject, input, output, ChangeDetectionStrategy } from "@angular/core";
import { TranslatePipe } from "@ngx-translate/core";
import { RegionsService } from "app/providers/regions-service/regions.service";

import { BulletinPhotoModel } from "../models/bulletin-photo.model";

@Component({
  selector: "app-avalanche-photo-preview",
  templateUrl: "avalanche-photo-preview.component.html",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe],
})
export class AvalanchePhotoPreviewComponent {
  regionsService = inject(RegionsService);

  /** Set by the parent from `CreateBulletinComponent.isDisabled()`. */
  readonly disabled = input<boolean>(undefined);
  readonly photo = input<BulletinPhotoModel>(undefined);
  /** Upload state is owned by `AvalanchePhotoComponent`, which also handles drag & drop. */
  readonly uploading = input<boolean>(false);
  /** Shown in the header until the next upload attempt. */
  readonly uploadFailed = input<boolean>(false);
  readonly deleteAvalanchePhotoEvent = output<void>();
  readonly photoFileSelectedEvent = output<File>();

  deleteAvalanchePhoto(event: Event) {
    event.stopPropagation();
    this.deleteAvalanchePhotoEvent.emit();
  }

  onPhotoFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) {
      this.photoFileSelectedEvent.emit(file);
    }
  }
}
