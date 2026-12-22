import { Component } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import {
  provideRouter,
  RouterOutlet,
  Routes,
  withInMemoryScrolling,
} from "@angular/router";
import { authGuard } from "./app/api";
import { Login } from "./app/login";
import { Shell } from "./app/shell";
import { Dashboard } from "./app/dashboard";
import { ResourcePage } from "./app/resource-page";
import { Transcripts } from "./app/transcripts";
import { Settings } from "./app/settings";
@Component({
  selector: "app-root",
  standalone: true,
  imports: [RouterOutlet],
  template: "<router-outlet/>",
})
class App {}
const routes: Routes = [
  { path: "sign-in", component: Login, title: "Sign in | Rosterquill" },
  {
    path: "",
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: "", pathMatch: "full", redirectTo: "overview" },
      {
        path: "overview",
        component: Dashboard,
        title: "Overview | Rosterquill",
      },
      {
        path: "transcripts",
        component: Transcripts,
        title: "Transcripts | Rosterquill",
      },
      {
        path: "settings",
        component: Settings,
        title: "Settings | Rosterquill",
      },
      {
        path: ":resource",
        component: ResourcePage,
        title: "Workspace | Rosterquill",
      },
    ],
  },
  { path: "**", redirectTo: "overview" },
];
bootstrapApplication(App, {
  providers: [
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: "top" }),
    ),
  ],
}).catch((error) => console.error("Rosterquill could not start", error));
