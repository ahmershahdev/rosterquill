import { Component, Input } from "@angular/core";
const paths: Record<string, string> = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  inbox: "M4 4h16l2 10v6H2v-6z M2 14h6l2 3h4l2-3h6",
  building:
    "M3 21h18 M5 21V5l14-2v18 M9 7h.01 M9 11h.01 M9 15h.01 M15 6h.01 M15 10h.01 M15 14h.01 M10 21v-3h4v3",
  layers: "M12 2 2 7l10 5 10-5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  book: "M4 19V4c4-1 6 0 8 2 2-2 4-3 8-2v15c-4-1-6 0-8 2-2-2-4-3-8-2z M12 6v15",
  check:
    "M9 11l3 3 8-8 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10",
  calendar: "M3 6h18v15H3z M7 3v6 M17 3v6 M3 12h18 M7 16h2 M12 16h2",
  clipboard: "M8 4H5v17h14V4h-3 M8 2h8v5H8z M8 12h8 M8 16h6",
  file: "M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6",
  award:
    "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12 M8 14l-2 8 6-3 6 3-2-8 M10 9l1 1 3-3",
  wallet:
    "M3 5h16v14H3z M3 5l14-3v3 M16 10h5v5h-5a2.5 2.5 0 0 1 0-5 M17 12.5h.01",
  receipt: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8 M8 13h8 M8 17h5",
  message:
    "M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.9-5A9 9 0 1 1 21 11z M8 11h8 M8 14h5",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16 M17 17l4 4",
  plus: "M12 5v14 M5 12h14",
  arrow: "M7 17 17 7 M7 7h10v10",
  chevron: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  close: "M6 6l12 12 M18 6 6 18",
  menu: "M4 7h16 M4 12h16 M4 17h16",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M10 2h4l.6 3 2.5 1.5 3-.9 2 3.4-2.1 2.2v3l2.1 2.2-2 3.4-3-.9-2.5 1.5-.6 3h-4l-.6-3-2.5-1.5-3 .9-2-3.4L4 14.2v-3L1.9 9l2-3.4 3 .9L9.4 5z",
  logout: "M10 17l5-5-5-5 M15 12H3 M13 3h8v18h-8",
  edit: "M5 19l4-.8L20 7l-5-5L4 13.2z M13 4l5 5",
  download: "M12 3v12 M7 10l5 5 5-5 M4 15v6h16v-6",
  trash: "M4 7h16 M9 7V3h6v4 M6 7l1 14h10l1-14 M10 11v6 M14 11v6",
  refresh:
    "M20 7a9 9 0 0 0-15-1L2 10 M2 4v6h6 M4 17a9 9 0 0 0 15 1l3-4 M22 20v-6h-6",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  "eye-off":
    "M3 3l18 18 M10.7 5.1a12 12 0 0 1 1.3-.1c6 0 10 7 10 7a19 19 0 0 1-3.1 3.8 M6.2 6.3C3.4 8.1 2 12 2 12s4 7 10 7a10.8 10.8 0 0 0 5.2-1.4 M10 10a3 3 0 0 0 4 4",
  moon: "M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2",
};
@Component({
  selector: "rq-icon",
  standalone: true,
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path [attr.d]="path" />
  </svg>`,
  styles: [
    `
      :host {
        display: inline-flex;
        width: 20px;
        height: 20px;
        flex: none;
        vertical-align: middle;
      }
      svg {
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class Icon {
  @Input({ required: true }) name = "";
  get path() {
    return paths[this.name] ?? paths.file;
  }
}
