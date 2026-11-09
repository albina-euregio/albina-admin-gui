import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject, OnInit, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { TranslatePipe } from "@ngx-translate/core";
import { AuthenticationService } from "app/providers/authentication-service/authentication.service";
import { TabsModule } from "ngx-bootstrap/tabs";

import { LineaExportComponent } from "./lineaexport.component";
import { StatisticsWorkspaceComponent } from "./statistics/statistics-workspace.component";

/** Route segments of the tabs; `awsstats` and `yearlystats` are kept for existing links. */
const TABS = ["lineaexport", "awsstats", "yearlystats"] as const;
type Tab = (typeof TABS)[number];

@Component({
  selector: "app-graphics",
  standalone: true,
  imports: [TranslatePipe, TabsModule, LineaExportComponent, StatisticsWorkspaceComponent],
  templateUrl: "./graphics.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class GraphicsComponent implements OnInit {
  authenticationService = inject(AuthenticationService);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);

  protected readonly activeTab = signal<Tab>("lineaexport");

  ngOnInit() {
    this.activatedRoute.params.subscribe((params) => {
      const tab = params["tab"] as Tab | undefined;
      if (tab && TABS.includes(tab)) {
        this.activeTab.set(tab);
      }
    });
  }

  protected showTab(tab: Tab) {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.router.navigate([tab], { relativeTo: this.activatedRoute.parent });
  }
}
