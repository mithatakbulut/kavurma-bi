// Weekly subscriber-flow maths for the overview chart. Net and churn are
// derived from the week rows and the snapshot's active count, so the chart,
// the detail strip and the KPI block cannot drift apart.
import { dateOf, fmtDay, pct } from './format.js';

const WEEK_DAYS = 6;
const DASH = '\u2014';

export const weekNet = (week) => week.joined - week.cancelled;

// Churn is cancellations over the subscribers the week started with. A week
// with no usable base (a new or empty book) has no churn rate instead of NaN.
export const churnRate = (cancelled, base) => (
  Number.isFinite(cancelled) && Number.isFinite(base) && base > 0 ? cancelled / base : null
);

// Walk back from the snapshot's active count so every week carries the base it
// started from, its net delta and its weekly churn rate.
export function weeksWithStats(weeks, activeAtEnd) {
  if (!Array.isArray(weeks) || !Number.isFinite(activeAtEnd)) return [];
  let endBase = activeAtEnd;
  const stats = new Array(weeks.length);
  for (let index = weeks.length - 1; index >= 0; index -= 1) {
    const week = weeks[index];
    const net = weekNet(week);
    const startBase = endBase - net;
    stats[index] = {
      ...week,
      net,
      startBase,
      endBase,
      churnRate: churnRate(week.cancelled, startBase)
    };
    endBase = startBase;
  }
  return stats;
}

// Period totals for the chart summary and the idle detail strip. churnRate is
// the window's cancellations over the base it opened with, so a 4-week window
// matches the KPI block's monthly churn.
export function summarizeFlow(weeks) {
  const list = Array.isArray(weeks) ? weeks : [];
  const joined = list.reduce((sum, week) => sum + week.joined, 0);
  const cancelled = list.reduce((sum, week) => sum + week.cancelled, 0);
  const rates = list.map((week) => week.churnRate).filter((rate) => Number.isFinite(rate));
  return {
    count: list.length,
    joined,
    cancelled,
    net: joined - cancelled,
    startBase: list[0]?.startBase ?? null,
    endBase: list.at(-1)?.endBase ?? null,
    churnRate: churnRate(cancelled, list[0]?.startBase),
    meanWeeklyChurn: rates.length ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : null
  };
}

export const findWeek = (weeks, start) => (weeks || []).find((week) => week.start === start) ?? null;

// A selected week survives a period change only while it is still in the
// window; otherwise the chart falls back to the period summary.
export const keepWeekInWindow = (weeks, start) => (start && findWeek(weeks, start) ? start : null);

export const netTone = (net) => (net > 0 ? 'pos' : net < 0 ? 'neg' : 'flat');

export const formatChurn = (rate) => (Number.isFinite(rate) ? pct.format(rate) : DASH);

const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const weekEnd = (start) => {
  const date = dateOf(start);
  date.setDate(date.getDate() + WEEK_DAYS);
  return toIso(date);
};

// "16 Kas – 22 Kas 2026": the Monday-start week covers six further days.
export const weekRangeLabel = (start) => (
  `${fmtDay(start)} \u2013 ${fmtDay(weekEnd(start))} ${dateOf(start).getFullYear()}`
);

const CHURN_WORDS = {
  above: 'dönem ortalamasının üzerinde',
  below: 'dönem ortalamasının altında',
  level: 'dönem ortalamasına yakın'
};

// One sentence an operator can act on: the direction of the week, then the
// churn reading against the visible period's weekly average.
export function flowNote(week, summary) {
  if (!week) return '';
  const mean = summary?.meanWeeklyChurn;
  let churn = '';
  if (Number.isFinite(week.churnRate) && Number.isFinite(mean) && mean > 0) {
    const ratio = week.churnRate / mean;
    const word = ratio > 1.1 ? 'above' : ratio < 0.9 ? 'below' : 'level';
    churn = `; churn ${CHURN_WORDS[word]}`;
  }
  if (week.net < 0) return `Net kayıp: iptaller katılımı aştı${churn}. Riskli abonelere müdahale öncelikli.`;
  if (week.net === 0) return `Katılım ve iptal dengede, net değişim yok${churn}.`;
  return `Net büyüme pozitif, katılım iptallerin önünde${churn}.`;
}
