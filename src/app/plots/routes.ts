import { Routes } from "@angular/router";

import { AuthGuard } from "../guards/auth.guard";
import { PlotsComponent } from "./plots.component";

export default [
  {
    path: ":tab",
    component: PlotsComponent,
    canActivate: [AuthGuard],
  },
  {
    path: "",
    component: PlotsComponent,
    canActivate: [AuthGuard],
  },
] satisfies Routes;
