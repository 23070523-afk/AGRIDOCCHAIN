export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bills: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/>',
  issue: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>',
  paymentQueue: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>',
  transferQueue: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  receiveQueue: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  surrenderQueue: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>',
  returnQueue: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>',
  verify: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
  history: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  chain: '<rect x="2" y="7" width="7" height="7" rx="1.5"/><rect x="15" y="7" width="7" height="7" rx="1.5"/><path d="M9 10.5h6"/><path d="M5.5 14v3.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V14"/>',
  profile: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  ship: '<path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M12 10v4"/><path d="M12 2v3"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  chevronRight: '<polyline points="9 18 15 12 9 6"/>',
  upload: '<polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
};

export function icon(name, size = 18, className = '') {
  const path = ICONS[name] ?? ICONS.bills;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function brandLogo(size = 38) {
  return `<svg class="brand-svg" width="${size}" height="${size}" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="2" y="2" width="40" height="40" rx="10" fill="#14263B" stroke="#EAC781" stroke-width="1.8"/>
    <path d="M22 9L11.5 30H16.2L18.4 25.2H25.6L27.8 30H32.5L22 9ZM19.9 21.6L22 16.8L24.1 21.6H19.9Z" fill="#EAC781"/>
    <path d="M8.5 33.5C11.2 31.8 13.8 31.8 16.5 33.5C19.2 35.2 21.8 35.2 24.5 33.5C27.2 31.8 29.8 31.8 32.5 33.5C33.8 34.3 34.8 34.5 35.8 34.4" stroke="#4FD1C5" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

export function containerShipHeroSvg() {
  return `<svg class="hero-ship-svg" viewBox="0 0 420 180" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="hullGrad" x1="40" y1="110" x2="360" y2="145" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#0F1F33"/>
        <stop offset="100%" stop-color="#1E3A5F"/>
      </linearGradient>
    </defs>
    <!-- Radar / Route arcs -->
    <circle cx="330" cy="48" r="34" stroke="#EAC781" stroke-opacity="0.18" stroke-dasharray="4 4"/>
    <circle cx="330" cy="48" r="56" stroke="#EAC781" stroke-opacity="0.1" stroke-dasharray="3 5"/>
    <circle cx="330" cy="48" r="4" fill="#EAC781" fill-opacity="0.65"/>
    <!-- Superstructure / Bridge -->
    <rect x="286" y="48" width="44" height="58" rx="3" fill="#E2E8F0" fill-opacity="0.92"/>
    <rect x="292" y="55" width="32" height="8" rx="1.5" fill="#14263B"/>
    <rect x="292" y="68" width="32" height="5" rx="1" fill="#94A3B8" fill-opacity="0.6"/>
    <rect x="292" y="77" width="32" height="5" rx="1" fill="#94A3B8" fill-opacity="0.6"/>
    <rect x="304" y="34" width="10" height="14" rx="1.5" fill="#EAC781"/>
    <line x1="309" y1="22" x2="309" y2="34" stroke="#EAC781" stroke-width="2"/>
    <!-- Container stacks -->
    <g stroke="#0F1F33" stroke-width="1.2">
      <rect x="92" y="84" width="36" height="20" rx="2" fill="#EAC781"/>
      <rect x="130" y="84" width="36" height="20" rx="2" fill="#2A8C7D"/>
      <rect x="168" y="84" width="36" height="20" rx="2" fill="#3B6E9C"/>
      <rect x="206" y="84" width="36" height="20" rx="2" fill="#EAC781"/>
      <rect x="244" y="84" width="36" height="20" rx="2" fill="#2A8C7D"/>

      <rect x="110" y="62" width="36" height="20" rx="2" fill="#3B6E9C"/>
      <rect x="148" y="62" width="36" height="20" rx="2" fill="#EAC781"/>
      <rect x="186" y="62" width="36" height="20" rx="2" fill="#176E60"/>
      <rect x="224" y="62" width="36" height="20" rx="2" fill="#3B6E9C"/>

      <rect x="132" y="40" width="36" height="20" rx="2" fill="#2A8C7D"/>
      <rect x="170" y="40" width="36" height="20" rx="2" fill="#EAC781"/>
      <rect x="208" y="40" width="36" height="20" rx="2" fill="#4E84B4"/>
    </g>
    <!-- Ship Hull -->
    <path d="M36 106H358L340 144H62L36 106Z" fill="url(#hullGrad)" stroke="#EAC781" stroke-opacity="0.45" stroke-width="1.5"/>
    <path d="M46 116H348" stroke="#EAC781" stroke-width="2" stroke-opacity="0.7"/>
    <circle cx="72" cy="126" r="3" fill="#EAC781" fill-opacity="0.7"/>
    <!-- Sea Waves -->
    <path d="M12 148C32 140 52 140 72 148C92 156 112 156 132 148C152 140 172 140 192 148C212 156 232 156 252 148C272 140 292 140 312 148C332 156 352 156 372 148C388 142 398 142 408 146" stroke="#7CE3D3" stroke-width="2.2" stroke-linecap="round" stroke-opacity="0.75"/>
    <path d="M28 162C48 156 68 156 88 162C108 168 128 168 148 162C168 156 188 156 208 162C228 168 248 168 268 162C288 156 308 156 328 162C348 168 368 168 388 162" stroke="#EAC781" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.4"/>
  </svg>`;
}

export function donutChartSvg(segments, total) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const nonZero = segments.filter((seg) => seg.value > 0);
  const arcs = total > 0 && nonZero.length
    ? nonZero.map((seg) => {
        const dash = (seg.value / total) * circumference;
        const circle = `<circle cx="80" cy="80" r="${radius}" fill="transparent" stroke="${seg.color}" stroke-width="20" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)"/>`;
        offset += dash;
        return circle;
      }).join('')
    : `<circle cx="80" cy="80" r="${radius}" fill="transparent" stroke="#E2E8F0" stroke-width="20"/>`;

  return `<div class="donut-layout">
    <svg class="donut-svg" width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Biểu đồ trạng thái vận đơn">
      ${arcs}
      <text x="80" y="76" text-anchor="middle" class="donut-total">${total}</text>
      <text x="80" y="96" text-anchor="middle" class="donut-caption">Vận đơn</text>
    </svg>
    <ul class="donut-legend">
      ${segments.map((seg) => {
        const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
        return `<li>
          <span class="legend-left"><span class="legend-dot" style="background:${seg.color}"></span><span>${escapeHtml(seg.label)}</span></span>
          <span class="legend-val"><strong>${seg.value}</strong> <span class="muted">(${pct}%)</span></span>
        </li>`;
      }).join('')}
    </ul>
  </div>`;
}

export function confirmDialog({ title, message, details = [], confirmText = 'Xác nhận', tone = 'primary' }) {
  return new Promise((resolve) => {
    const existing = document.querySelector('#agridoc-confirm-dialog');
    existing?.remove();

    const dialog = document.createElement('dialog');
    dialog.id = 'agridoc-confirm-dialog';
    dialog.className = 'confirm-dialog';
    dialog.innerHTML = `<form method="dialog" class="confirm-card">
      <div class="confirm-header">
        <span class="confirm-icon ${tone === 'danger' ? 'is-danger' : ''}">${icon(tone === 'danger' ? 'alert' : 'verify', 20)}</span>
        <h3>${escapeHtml(title)}</h3>
      </div>
      <p class="confirm-message">${escapeHtml(message)}</p>
      ${details.length ? `<dl class="confirm-details">${details.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="confirm-actions">
        <button type="button" class="btn btn-secondary" data-cancel>Hủy bỏ</button>
        <button type="submit" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHtml(confirmText)}</button>
      </div>
    </form>`;

    document.body.append(dialog);
    const cleanup = (accepted) => {
      dialog.close();
      dialog.remove();
      resolve(accepted);
    };
    dialog.querySelector('[data-cancel]').addEventListener('click', () => cleanup(false));
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      cleanup(false);
    });
    dialog.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      cleanup(true);
    });
    dialog.showModal();
  });
}
