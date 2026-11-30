// Hand-built SVG artwork. All decorative art is aria-hidden.

// Logo mark: two interlocking rings — a "duet" of people and AI.
export const logoMark = (size = 32, cls = 'logo-mark') => `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="16" fill="#17222b"/><circle cx="25" cy="32" r="12.5" fill="none" stroke="#3cc4a8" stroke-width="6"/><circle cx="39" cy="32" r="12.5" fill="none" stroke="#ff8458" stroke-width="6"/><path d="M28.24 19.93A12.5 12.5 0 0 1 35.24 24.83" fill="none" stroke="#3cc4a8" stroke-width="6"/></svg>`;

export const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#17222b"/><circle cx="25" cy="32" r="12.5" fill="none" stroke="#3cc4a8" stroke-width="6"/><circle cx="39" cy="32" r="12.5" fill="none" stroke="#ff8458" stroke-width="6"/><path d="M28.24 19.93A12.5 12.5 0 0 1 35.24 24.83" fill="none" stroke="#3cc4a8" stroke-width="6"/></svg>
`;

export const logoFullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 64"><rect width="64" height="64" rx="16" fill="#17222b"/><circle cx="25" cy="32" r="12.5" fill="none" stroke="#3cc4a8" stroke-width="6"/><circle cx="39" cy="32" r="12.5" fill="none" stroke="#ff8458" stroke-width="6"/><path d="M28.24 19.93A12.5 12.5 0 0 1 35.24 24.83" fill="none" stroke="#3cc4a8" stroke-width="6"/><text x="80" y="43" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="32" font-weight="700" fill="#17222b" letter-spacing="-0.5">Agi<tspan fill="#e2583e">Duet</tspan></text></svg>
`;

// Product illustrations (viewBox 400x240).
export const art = {
  arrival: `<svg viewBox="0 0 400 240" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
  <rect width="400" height="240" fill="#e6efff"/>
  <path d="M-10 190 C 80 150, 140 200, 220 160 S 360 120, 420 150 L420 260 L-10 260Z" fill="#cfe0ff"/>
  <path d="M40 70 C 120 30, 220 40, 330 90" fill="none" stroke="#2f6fde" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>
  <g transform="translate(330 90) rotate(25)"><path d="M-14 0 L14 0 M0 0 L-6 -12 M0 0 L-6 12 M12 0 L8 -5 M12 0 L8 5" stroke="#2f6fde" stroke-width="4" stroke-linecap="round" fill="none"/></g>
  <g transform="translate(120 82) rotate(-6)">
    <rect width="110" height="146" rx="12" fill="#1f3f86"/>
    <circle cx="55" cy="60" r="24" fill="none" stroke="#f5c96a" stroke-width="3"/>
    <path d="M31 60 H79 M55 36 C 43 48, 43 72, 55 84 M55 36 C 67 48, 67 72, 55 84" fill="none" stroke="#f5c96a" stroke-width="2"/>
    <rect x="28" y="104" width="54" height="6" rx="3" fill="#f5c96a" opacity=".8"/>
    <rect x="36" y="118" width="38" height="5" rx="2.5" fill="#f5c96a" opacity=".5"/>
  </g>
  <g transform="translate(212 104) rotate(5)">
    <rect width="120" height="92" rx="10" fill="#fff" stroke="#bcd0f5" stroke-width="2"/>
    <rect x="14" y="16" width="60" height="7" rx="3.5" fill="#2f6fde"/>
    <rect x="14" y="34" width="92" height="6" rx="3" fill="#d5e1f7"/>
    <rect x="14" y="48" width="80" height="6" rx="3" fill="#d5e1f7"/>
    <rect x="14" y="62" width="70" height="6" rx="3" fill="#d5e1f7"/>
    <circle cx="96" cy="70" r="15" fill="none" stroke="#e2583e" stroke-width="3"/>
    <path d="M89 70 l5 5 l9 -10" fill="none" stroke="#e2583e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`,

  ruinsoul: `<svg viewBox="0 0 400 240" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
  <defs><radialGradient id="lx-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe6a8"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></radialGradient></defs>
  <rect width="400" height="240" fill="#231d4a"/>
  <g fill="#fff" opacity=".7"><circle cx="40" cy="30" r="1.5"/><circle cx="90" cy="60" r="1"/><circle cx="160" cy="24" r="1.2"/><circle cx="350" cy="40" r="1.5"/><circle cx="300" cy="18" r="1"/><circle cx="220" cy="54" r="1"/></g>
  <circle cx="290" cy="70" r="60" fill="url(#lx-glow)" opacity=".55"/>
  <circle cx="290" cy="70" r="26" fill="#fbe3a6"/>
  <path d="M-10 200 L60 120 L110 170 L170 90 L240 180 L300 130 L410 210 L410 260 L-10 260Z" fill="#3b3175"/>
  <path d="M-10 230 L80 170 L150 210 L230 150 L320 215 L410 180 L410 260 L-10 260Z" fill="#4c3f95"/>
  <path d="M30 200 C 120 186, 260 214, 380 196" stroke="#a89cf0" stroke-width="2" fill="none" opacity=".5"/>
  <g transform="translate(150 70) rotate(-35)">
    <rect x="-3" y="-50" width="6" height="74" rx="3" fill="#e9e4ff"/>
    <rect x="-13" y="22" width="26" height="5" rx="2.5" fill="#f5c96a"/>
    <rect x="-2.5" y="27" width="5" height="18" rx="2" fill="#f5c96a"/>
  </g>
  <path d="M120 120 C 150 108, 170 112, 196 96" stroke="#e9e4ff" stroke-width="2" fill="none" opacity=".5" stroke-linecap="round"/>
  <g transform="translate(212 150)"><path d="M0 -14 L10 0 L0 14 L-10 0Z" fill="#7de3cf"/><path d="M0 -14 L10 0 L0 0Z" fill="#b6f3e7"/></g>
</svg>`,

  wanli: `<svg viewBox="0 0 400 240" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
  <rect width="400" height="240" fill="#f6eedc"/>
  <circle cx="320" cy="58" r="28" fill="#e9a23b"/>
  <path d="M-10 120 C 80 96, 150 110, 230 100 S 360 92, 410 108 L410 140 L-10 140Z" fill="#c9d6a3"/>
  <path d="M-10 140 H410 V260 H-10Z" fill="#7fa65a"/>
  <g stroke="#5c8a3e" stroke-width="3" stroke-linecap="round">
    <path d="M-10 160 L 200 240"/><path d="M60 150 L 230 240"/><path d="M130 146 L 262 240"/><path d="M200 144 L 300 240"/><path d="M270 146 L 340 240"/><path d="M340 150 L 380 240"/>
  </g>
  <path d="M-10 140 H410" stroke="#a8c486" stroke-width="2"/>
  <g transform="translate(70 92)"><path d="M0 28 L30 4 L60 28Z" fill="#7a4a2a"/><rect x="8" y="28" width="44" height="22" fill="#efe1c2"/><rect x="24" y="36" width="12" height="14" fill="#7a4a2a"/></g>
  <g transform="translate(300 110)"><path d="M-24 14 H24 L16 24 H-16Z" fill="#7a4a2a"/><path d="M0 14 V-18" stroke="#7a4a2a" stroke-width="2"/><path d="M2 -16 L22 8 H2Z" fill="#fff8e6"/></g>
  <g transform="translate(200 116)" fill="#e2c35a"><ellipse cx="0" cy="0" rx="3" ry="7" transform="rotate(-20)"/><ellipse cx="7" cy="-9" rx="3" ry="7" transform="rotate(10 7 -9)"/><ellipse cx="-6" cy="-14" rx="3" ry="7" transform="rotate(-30 -6 -14)"/><path d="M0 4 C 2 14, 0 22, -2 30" stroke="#b08a2e" stroke-width="2" fill="none"/></g>
</svg>`,
};

// Small line icons (24x24), currentColor.
const ic = (d) => `<svg class="icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const icons = {
  arrow: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  external: ic('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  mail: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  chat: ic('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>'),
  info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  globe: ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>'),
  check: ic('<path d="m5 12 5 5 9-10"/>'),
  play: ic('<path d="M7 5v14l12-7Z"/>'),
};
