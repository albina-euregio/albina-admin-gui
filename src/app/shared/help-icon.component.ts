import { Component, input } from "@angular/core";
import { TranslatePipe } from "@ngx-translate/core";
import { TooltipModule } from "ngx-bootstrap/tooltip";

@Component({
  selector: "app-help-icon",
  template: `<button
    type="button"
    class="btn btn-sm btn-bare--grey btn-icon awsstats-chart-tooltip"
    [tooltip]="help() | translate"
    placement="top"
    triggers="focus"
    container="body"
    aria-label="Show help"
  >
    <i class="ph ph-question"></i>
  </button>`,
  imports: [TooltipModule, TranslatePipe],
})
export class HelpIconComponent {
  /**
   * The help string to show. Can either be an i18n key or a translated string.
   */
  help = input.required<string>();
}
