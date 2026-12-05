// Logo and the two small line icons the site still uses. No illustrations.

// Logo mark: two interlocking rings (warm = people, cool = AI) on a night-blue square.
const MARK = '<rect width="64" height="64" rx="12" fill="#0A1022"/><rect x=".5" y=".5" width="63" height="63" rx="11.5" fill="none" stroke="#7FD6EA" stroke-opacity=".35"/><circle cx="25" cy="32" r="12.5" fill="none" stroke="#E9C48C" stroke-width="5"/><circle cx="39" cy="32" r="12.5" fill="none" stroke="#7FD6EA" stroke-width="5"/><path d="M28.24 19.93A12.5 12.5 0 0 1 35.24 24.83" fill="none" stroke="#E9C48C" stroke-width="5"/>';

export const logoMark = (size = 32, cls = 'logo-mark') => `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${MARK}</svg>`;

export const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${MARK}</svg>
`;

export const logoFullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 64">${MARK}<text x="80" y="43" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="32" font-weight="600" fill="#0A1022">AgiDuet</text></svg>
`;

// Small line icons (24x24), currentColor.
const ic = (d) => `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const icons = {
  arrow: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  external: ic('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
};
