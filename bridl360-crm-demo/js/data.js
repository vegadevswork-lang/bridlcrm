/* Reference data and fallback property list for Bridl360 CRM. */

const PROPERTIES = [
  {
    id: 'brigade-barcelona',
    code: 'BRIGADE-BARCELONA',
    title: 'Brigade Barcelona',
    location: 'Kokapet',
    city: 'Hyderabad',
    type: 'apartment',
    bhk: '3 & 4 BHK',
    price: 0,
    status: 'available',
    hue: 222,
    style: 'tower',
  },
  {
    id: 'prestige-golden-grove',
    code: 'PRESTIGE-GOLDEN-GROVE',
    title: 'Prestige Golden Grove',
    location: 'Tellapur',
    city: 'Hyderabad',
    type: 'apartment',
    bhk: '2, 3 & 4 BHK',
    price: 0,
    status: 'available',
    hue: 205,
    style: 'twin',
  },
  {
    id: 'godrej-epoque-neopolis',
    code: 'GODREJ-EPOQUE-NEOPOLIS',
    title: 'Godrej Epoque, Neopolis',
    location: 'Kokapet',
    city: 'Hyderabad',
    type: 'apartment',
    bhk: '3 & 4 BHK',
    price: 0,
    status: 'available',
    hue: 160,
    style: 'tower',
  },
  {
    id: 'silpas-rv-vibhuman',
    code: 'SILPAS-RV-VIBHUMAN',
    title: "Silpa's RV Vibhuman",
    location: 'Kondapur',
    city: 'Hyderabad',
    type: 'apartment',
    bhk: '2 & 3 BHK',
    price: 0,
    status: 'available',
    hue: 215,
    style: 'twin',
  },
];

const SOURCES = {
  project_enquiry: { label: 'Project Enquiry', cls: 'b-blue' },
  consultation: { label: 'Consultation', cls: 'b-purple' },
  callback: { label: 'Callback', cls: 'b-amber' },
};

const STATUS = {
  new: { label: 'New', cls: 'b-blue' },
  contacted: { label: 'Contacted', cls: 'b-amber' },
  site_visit: { label: 'Site Visit', cls: 'b-green' },
  closed: { label: 'Closed', cls: 'b-gray' },
};

const BUDGETS = [
  { id: 'under-1.3', label: 'Under ₹1.3 Cr' },
  { id: '1.3-3', label: '₹1.3 Cr – ₹3 Cr' },
  { id: '3-6', label: '₹3 Cr – ₹6 Cr' },
  { id: '6-plus', label: '₹6 Cr+' },
];

function art(p) {
  const id = 'sk' + (p.code || p.id || 'x') + Math.random().toString(36).slice(2, 6);
  const h = p.hue ?? 220;
  let s = `<svg class="art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${h} 75% 84%)"/><stop offset="1" stop-color="hsl(${h} 70% 96%)"/></linearGradient></defs>
  <rect width="320" height="180" fill="url(#${id})"/>
  <circle cx="268" cy="40" r="17" fill="#fff" opacity=".75"/>
  <ellipse cx="60" cy="44" rx="34" ry="8" fill="#fff" opacity=".55"/><ellipse cx="190" cy="30" rx="26" ry="6" fill="#fff" opacity=".45"/>`;
  const wins = (x, y, cols, rows, w, hh, gx, gy, fill) => {
    let o = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) o += `<rect x="${x + c * (w + gx)}" y="${y + r * (hh + gy)}" width="${w}" height="${hh}" rx="1" fill="${fill}"/>`;
    return o;
  };
  const tree = (x, y, r = 11) => `<rect x="${x - 1.5}" y="${y}" width="3" height="12" fill="#6b4f35"/><circle cx="${x}" cy="${y - 2}" r="${r}" fill="hsl(120 30% 42%)"/><circle cx="${x - 4}" cy="${y - 6}" r="${r * .55}" fill="hsl(110 35% 55%)"/>`;
  if (p.style === 'villa') {
    s += `<rect x="70" y="92" width="180" height="70" fill="#f3ece1"/><path d="M58 96 160 46l102 50z" fill="#b5583a"/><rect x="200" y="74" width="40" height="88" fill="#e9dfd0"/><path d="M194 78 220 60l26 18z" fill="#9c4a30"/>
    ${wins(86, 106, 4, 2, 16, 14, 12, 12, '#3e4c5e')}<rect x="150" y="128" width="22" height="34" fill="#7a5638"/>${wins(208, 92, 2, 3, 10, 12, 5, 10, '#3e4c5e')}`;
    s += tree(42, 140, 14) + tree(282, 142, 12);
  } else if (p.style === 'glass') {
    s += `<rect x="102" y="16" width="116" height="148" fill="hsl(${h} 45% 40%)"/><rect x="218" y="26" width="14" height="138" fill="hsl(${h} 40% 30%)"/>`;
    for (let r = 0; r < 12; r++) s += `<rect x="108" y="${24 + r * 11.5}" width="104" height="8" fill="hsl(${h} 60% ${62 + (r % 3) * 6}%)" opacity=".9"/>`;
    s += `<rect x="40" y="96" width="62" height="68" fill="#e6e1d8"/>${wins(48, 104, 3, 4, 12, 9, 7, 6, '#3e4c5e')}`;
  } else {
    const towers = p.style === 'twin' ? [[70, 46, 70, 116], [170, 26, 80, 136]] : [[96, 22, 92, 140], [196, 64, 60, 98]];
    for (const [x, y, w, hh] of towers) {
      s += `<rect x="${x + w}" y="${y + 6}" width="10" height="${hh - 6}" fill="#cfc4b5"/><rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="#efe7dc"/>`;
      const cols = Math.floor((w - 10) / 16), rows = Math.floor((hh - 16) / 15);
      s += wins(x + 7, y + 9, cols, rows, 10, 8, 6, 7, '#3e4c5e');
      for (let r = 0; r < rows; r++) s += `<rect x="${x}" y="${y + 18 + r * 15}" width="${w}" height="1.6" fill="#fff" opacity=".9"/>`;
    }
  }
  s += `<rect y="160" width="320" height="20" fill="hsl(110 26% 60%)"/>${p.style !== 'villa' ? tree(30, 150, 11) + tree(292, 150, 12) : ''}</svg>`;
  return s;
}
