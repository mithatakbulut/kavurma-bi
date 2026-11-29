/* Pure helpers behind the drawer's "Risk & Müdahale" tab.

   The demo bundle has one risk score per subscriber but no stored factor
   table, so the breakdown is a deterministic decomposition of that score:
   fixed weights are applied to the score and the rounding remainder is
   distributed by largest fraction. The rows therefore always add up to the
   displayed score and every figure on screen can be traced to src/data.js. */
import data from '../data.js';
import { fmtAgo, fmtDay, int, riskLevel } from './format.js';
import { canAddInterventionNote, ROLE_LABELS } from './roles.js';

export const RISK_FACTORS = Object.freeze([
  { key: 'signal', label: 'Sinyal baskısı', weight: 0.55, hint: 'Son davranış sinyali' },
  { key: 'delivery', label: 'Teslimat tazeliği', weight: 0.25, hint: 'Son kutuya göre geçen süre' },
  { key: 'tenure', label: 'Üyelik eğrisi', weight: 0.12, hint: 'Üyelik süresi ve plan' },
  { key: 'engagement', label: 'Etkileşim açığı', weight: 0.08, hint: 'Destek, anket ve uygulama izleri' }
]);

export const NOTE_MAX = 280;

const clampScore = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

const factorDetail = (key, customer) => {
  switch (key) {
    case 'signal':
      return customer.signal;
    case 'delivery':
      return `Son kutu ${fmtAgo(customer.lastBox)}`;
    case 'tenure':
      return `${int.format(customer.months)} aylık üyelik · ${customer.plan}`;
    case 'engagement':
      return customer.risk >= 35
        ? 'Destek, anket ve uygulama izleri riskli segmentte'
        : 'Destek, anket ve uygulama izleri normal aralıkta';
    default:
      return '';
  }
};

export const riskBreakdown = (customer) => {
  const score = clampScore(customer?.risk);
  const rows = RISK_FACTORS.map((factor) => {
    const raw = score * factor.weight;
    return { ...factor, points: Math.floor(raw), fraction: raw - Math.floor(raw) };
  });

  let remaining = score - rows.reduce((total, row) => total + row.points, 0);
  const order = rows
    .map((row, index) => index)
    .sort((a, b) => rows[b].fraction - rows[a].fraction || a - b);
  for (let index = 0; remaining > 0; index += 1, remaining -= 1) {
    rows[order[index % order.length]].points += 1;
  }

  return rows.map(({ fraction, ...row }) => ({
    ...row,
    detail: factorDetail(row.key, customer)
  }));
};

export const riskRationale = (customer) => {
  const level = riskLevel(customer.risk);
  const lines = [
    `Son davranış sinyali: ${customer.signal}.`,
    `Son kutu ${fmtAgo(customer.lastBox)}; üyelik ${int.format(customer.months)} ay.`
  ];
  if (level.level === 'high') lines.push('Skor 60 ve üzerinde: geri kazanım görüşmesi öncelikli.');
  else if (level.level === 'watch') lines.push('Skor 35-59 aralığında: izleme listesinde, temas planı bekliyor.');
  else lines.push('Skor 35 altında: sağlıklı segmentte, rutin izleme yeterli.');
  return lines;
};

/* One read-only seed entry per subscriber plus one per linked action, so the
   tab is never empty before an operator writes the first note. */
export const seedInterventionLog = (customer, actions = data.actions) => {
  const entries = [{
    id: `seed-signal-${customer.id}`,
    at: data.snapshot.date,
    author: 'Risk motoru',
    role: 'system',
    kind: 'signal',
    text: `Sinyal izlemeye alındı: ${customer.signal}`
  }];

  actions
    .filter((action) => action.customerId === customer.id)
    .forEach((action) => {
      entries.push({
        id: `seed-${action.id}`,
        at: data.snapshot.date,
        author: 'Operasyon kuyruğu',
        role: 'system',
        kind: 'action',
        text: `${action.categoryLabel} aksiyonu ${action.status === 'resolved' ? 'çözüldü' : 'bekliyor'} · hedef ${fmtDay(action.due)}`
      });
    });

  return entries;
};

export const buildInterventionIndex = (customers = data.customers, actions = data.actions) => (
  Object.fromEntries(customers.map((customer) => [customer.id, seedInterventionLog(customer, actions)]))
);

export const createInterventionNote = ({ text, author, role, at, id }) => {
  if (!canAddInterventionNote(role)) return null;
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > NOTE_MAX) return null;
  const stamp = at || new Date().toISOString();
  return {
    id: id || `note-${stamp}-${clean.length}`,
    at: stamp,
    author: String(author ?? '').trim() || ROLE_LABELS[role],
    role,
    kind: 'note',
    text: clean
  };
};

export const fmtNoteTime = (iso) => {
  const value = String(iso ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return '';
  if (value.length <= 10) return fmtDay(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fmtDay(value);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${fmtDay(value)} · ${hours}:${minutes}`;
};
