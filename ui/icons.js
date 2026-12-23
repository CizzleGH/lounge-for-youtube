const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/>',
  subs: '<path d="M7 3h10M4 6h16"/><rect x="2" y="9" width="20" height="12" rx="3"/><path d="m10 12 5 3-5 3z"/>',
  library:
    '<path d="M3 6v14a1 1 0 0 0 1 1h14"/><rect x="7" y="3" width="14" height="14" rx="2"/><path d="m12 7 4 3-4 3z"/>',
  music:
    '<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  gaming:
    '<path d="M7 6h10c3 0 4 3 5 9 .7 5-2 6-5 2l-1-1H8l-1 1c-3 4-5.7 3-5-2 1-6 2-9 5-9Z"/><path d="M7 9v5m-2.5-2.5h5m6-1.5h.01m2.5 3h.01"/>',
  film: '<rect x="2" y="5" width="20" height="15" rx="3"/><path d="M2 10h20m-15-5 3 5m4-5 3 5"/>',
  settings:
    '<path d="m9 3 1-1h4l1 3 3 1 2-.5 2 3-2 2v3l2 2-2 3-3-.5-2 1-1 3h-4l-1-3-3-1-2 .5-2-3 2-2v-3l-2-2 2-3 3 .5 2-1z"/><circle cx="12" cy="12" r="3"/>',
  account:
    '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  play: '<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  sparkle:
    '<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z"/>',
  space:
    '<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="12" ry="3" transform="rotate(-28 12 12)"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
  full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  bookmark: '<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z"/>',
  check: '<path d="m4 13 5 5L21 6"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 10h1m3 0h1m3 0h1m3 0h.1M7 15h10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  external:
    '<path d="M13 3h8v8m0-8L10 14m0-9H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  gamepad:
    '<path d="M7 6h10c3 0 4 3 5 9 .7 5-2 6-5 2l-1-1H8l-1 1c-3 4-5.7 3-5-2 1-6 2-9 5-9Z"/><path d="M7 9v5m-2.5-2.5h5m6-1.5h.01m2.5 3h.01"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
};
export const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] || "") +
  "</svg>";
