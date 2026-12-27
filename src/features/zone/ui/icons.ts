// Піктограми однією товщиною лінії, намальовані під цю гру.
const svg = (body: string, view = '0 0 24 24') =>
  `<svg viewBox="${view}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  camera: svg('<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1.2 1.2 0 0 1 1.2 1.2v8.6A1.2 1.2 0 0 1 20 19H4a1.2 1.2 0 0 1-1.2-1.2V9.2A1.2 1.2 0 0 1 4 8Z"/><circle cx="12" cy="13.2" r="3.6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  soundOn: svg('<path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5H4Z"/><path d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  soundOff: svg('<path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5H4Z"/><path d="m16 9.6 4.8 4.8M20.8 9.6 16 14.4"/>'),
  chevron: svg('<path d="m9 5 7 7-7 7"/>'),
  folder: svg('<path d="M3.5 7.2A1.2 1.2 0 0 1 4.7 6h4.6l2 2.2h8A1.2 1.2 0 0 1 20.5 9.4v8.4a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2Z"/><path d="M8 13h8M8 16h5"/>'),
  next: svg('<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/>'),
} as const;
