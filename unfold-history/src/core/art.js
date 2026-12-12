// Small line icons and the book seal, shared by the workshop and reader.
const paths = {
  shelf: '<path d="M3 4h4v16H3zM9 4h4v16H9zM15 5l3.5-1L22 19l-3.5 1zM3 8h4m2 8h4"/>',
  book: '<path d="M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
  scroll: '<path d="M5 6a2 2 0 0 1 0-4h14a2 2 0 0 1 0 4H5Zm0 16a2 2 0 0 1 0-4h14a2 2 0 0 1 0 4H5ZM6 6v12M18 6v12M10 9v5m4-5v3"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1.3-2 3m0 3h.01"/>',
  sound: '<path d="M3 10v4h4l5 4V6l-5 4H3Zm13-2a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 10v4h4l5 4V6l-5 4H3Zm13-1 6 6m0-6-6 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6"/>',
  file: '<path d="M14 2H5v20h14V7ZM14 2v5h5M12 18v-8m-3 3 3-3 3 3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  arrow: '<path d="M2 12h19m-6-6 6 6-6 6"/>',
  back: '<path d="M21 12H3m6-6-6 6 6 6"/>',
  undo: '<path d="M3 10h11a6 6 0 0 1 0 12h-2M9 4l-6 6 6 6" transform="translate(0 -1)"/>',
  pen: '<path d="M8 14 19 2q3-1 2 2L11 17M8 14c-6 0-2 5-6 7 8 1 9-2 9-4Zm2-2 3 3"/>',
  delete: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  link: '<path d="m9 5 7 7-7 7"/>',
  route: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h8a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8"/>',
};
export const icon = (key) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[key]}</svg>`;
export const seal = `<svg aria-hidden="true" class="seal" viewBox="0 0 44 44">
  <path fill="currentColor" d="M3 1 22 0l18 1 3 3 1 20-1 16-2 3-24 1-14-1-2-2L0 20 1 4z"/>
  <g fill="none" stroke="#fff5dd" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
  <path d="M7 11q6-1 15 6 8-7 15-6v20q-8 0-15 5-7-5-15-5zM22 17v19M12 16v11l6 2M32 16v11l-6 2M17 20v4m10-4v4"/>
  <path d="m13 8 3-1 6 4 6-4 3 1"/></g></svg>`;
