const paths = {
  book: '<path d="M12 6.3C9.4 4 6.5 3.7 3 4.3v14.4c3.5-.6 6.4-.3 9 2 2.6-2.3 5.5-2.6 9-2V4.3c-3.5-.6-6.4-.3-9 2Zm0 0v14.4"/>',
  moon: '<path d="M20.5 15.1A8.6 8.6 0 0 1 8.9 3.5a8.8 8.8 0 1 0 11.6 11.6Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  focus: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  shrink: '<path d="M4 8h4V4m12 4h-4V4M4 16h4v4m12-4h-4v4"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
  sidebar: '<rect x="2.8" y="4" width="18.4" height="16" rx="2.3"/><path d="M9 4.5v15"/><path class="sidebar-arrow" d="m16.5 9-3 3 3 3"/>',
  bookmark: '<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l2.8 1.8"/>',
  translate: '<path d="M3 5h12M9 3v2m4 0c-1 4.6-4.5 8.1-9.5 10m2.5-7c1.2 2.8 3 4.6 6 6m1 6 4-9 4 9m-6.7-3h5.4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  note: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-8h.01"/>',
}

export function icon(name) {
  return `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
}
