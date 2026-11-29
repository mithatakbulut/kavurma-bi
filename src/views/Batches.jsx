import { useState } from 'react';
import { Link } from 'react-router-dom';
import data from '../data.js';
import {
  CAPACITY_ALERT_RATIO,
  boxesToKg,
  capacityUtilization,
  skippedImpact
} from '../lib/batchCapacity.js';
import { dateOf, fmtDay, fmtWeight, int, money, pct, RISK_FLOOR } from '../lib/format.js';

const DASH = '\u2014';

const STATUSES = [
  { key: 'all', label: 'Tümü' },
  { key: 'roasted', label: 'Kavruldu' },
  { key: 'packing', label: 'Paketlemede' },
  { key: 'planned', label: 'Planlandı' }
];

// The page is a snapshot, so the capacity and impact readings are derived once
// at module scope: the badge, the bar and the retention list stay in step.
const batchRows = data.roastBatches;
const capacityKg = boxesToKg(data.roast.capacity);
const utilization = capacityUtilization(batchRows, {
  capacityKg,
  alertRatio: CAPACITY_ALERT_RATIO
});
const impact = skippedImpact({
  skipped: data.roast.skipped,
  customers: data.customers,
  batches: batchRows,
  plans: data.plans,
  activeSubscribers: data.snapshot.activeSubscribers
});

const StatusBadge = ({ status, label }) => {
  const tone = status === 'roasted' ? 'ok' : status === 'packing' ? 'warn' : 'muted';
  return <span className={`badge ${tone}`}>{label}</span>;
};

const bandClass = (band) => (band ? `capacity-${band.key}` : 'neutral');

// One sentence that says what the reading costs the week: headroom, the alert
// threshold it crossed, or the overrun that has to be scheduled away.
const capacityNote = (reading) => {
  if (!reading.band) return 'Haftalık kapasite okunamadığı için kullanım hesaplanamadı.';
  if (reading.band.key === 'over') {
    return `${fmtWeight(reading.overKg)} kapasite aşımı · planlı partiler önceliklendirilmeli.`;
  }
  if (reading.band.key === 'near') {
    return `Uyarı eşiği %${reading.thresholdPercent} (${fmtWeight(reading.thresholdKg)}) aşıldı · ${fmtWeight(reading.remainingKg)} boş kapasite kaldı.`;
  }
  return `${fmtWeight(reading.remainingKg)} boş kapasite · uyarı eşiği %${reading.thresholdPercent} (${fmtWeight(reading.thresholdKg)}).`;
};

export default function Batches() {
  const [status, setStatus] = useState('all');
  const [impactOpen, setImpactOpen] = useState(false);
  const rows = batchRows.filter((item) => status === 'all' || item.status === status);

  const counts = {
    all: batchRows.length,
    roasted: batchRows.filter((item) => item.status === 'roasted').length,
    packing: batchRows.filter((item) => item.status === 'packing').length,
    planned: batchRows.filter((item) => item.status === 'planned').length
  };
  const totalKg = batchRows.reduce((sum, item) => sum + item.kg, 0);
  const roastedBoxes = batchRows
    .filter((item) => item.status === 'roasted')
    .reduce((sum, item) => sum + item.boxes, 0);
  const roastPct = Math.round(data.totals.boxesPct * 100);
  const skipsShare = impact.skippedShare === null ? DASH : pct.format(impact.skippedShare);
  const usedShare = utilization.percent === null ? DASH : `%${int.format(utilization.percent)}`;

  return (
    <section className="view" aria-labelledby="batches-title">
      <div className="title-row subs-title">
        <div>
          <h1 id="batches-title">Kavurma partileri</h1>
          <p className="view-sub">Haftalık kavurma planı, çekirdek menşeleri ve paketleme durumu.</p>
        </div>
        <div className="title-actions">
          <p className="stamp">
            {fmtDay(data.roast.nextRoast)} {dateOf(data.roast.nextRoast).getFullYear()} haftası
          </p>
        </div>
      </div>

      <div className="kpis" aria-label="Haftalık kavurma özeti">
        <div className="kpi lead">
          <p className="kpi-label">Planlanan kutu</p>
          <p className="kpi-value">{int.format(data.roast.boxes)}</p>
          <p className="kpi-delta">
            <span className="pos">%{roastPct} doluluk</span>{' '}
            <span className="baseline">{int.format(data.roast.capacity)} kapasite</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Kavrulacak çekirdek</p>
          <p className="kpi-value">{fmtWeight(totalKg)}</p>
          <p className="kpi-delta"><span className="baseline">{batchRows.length} aktif parti</span></p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Tamamlanan parti</p>
          <p className="kpi-value">{counts.roasted} / {batchRows.length}</p>
          <p className="kpi-delta">
            <span className="pos">{int.format(roastedBoxes)} kutu</span>{' '}
            <span className="baseline">kavruldu</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Atlayan abone</p>
          <p className="kpi-value">{int.format(data.roast.skipped)}</p>
          <p className="kpi-delta"><span className="baseline">bu hafta pas geçildi</span></p>
        </div>
      </div>

      <section className="panel capacity-panel" aria-labelledby="capacity-title">
        <div className="panel-head">
          <div>
            <h2 id="capacity-title">Kapasite Kullanımı &amp; Uyarı Eşiği</h2>
            <p className="meta">
              {fmtDay(data.roast.nextRoast)} haftası · {int.format(utilization.count)} parti ·
              {' '}uyarı eşiği %{utilization.thresholdPercent}
            </p>
          </div>
          <span className={`pill capacity-chip ${bandClass(utilization.band)}`}>
            {utilization.band ? utilization.band.label : 'Veri yok'}
          </span>
        </div>

        <div className="capacity-head">
          <p className="capacity-figure num">
            {fmtWeight(utilization.kg)} <small>/ {fmtWeight(utilization.capacityKg)} kapasite</small>
          </p>
          <p className="capacity-share num">{usedShare}</p>
        </div>

        <span
          className="capacity-track"
          role="progressbar"
          aria-label="Haftalık kavurma kapasitesi kullanımı"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={utilization.percent === null ? undefined : utilization.progress}
          aria-valuetext={`${fmtWeight(utilization.kg)} / ${fmtWeight(utilization.capacityKg)} · ${usedShare} kullanım · uyarı eşiği %${utilization.thresholdPercent}`}
        >
          <span
            className="capacity-fill"
            data-band={utilization.band ? utilization.band.key : 'unknown'}
            style={{ width: `${utilization.progress}%` }}
          />
          <span
            className="capacity-threshold"
            style={{ left: `${utilization.thresholdPercent}%` }}
            aria-hidden="true"
          />
        </span>

        <p className="capacity-note">{capacityNote(utilization)}</p>
      </section>

      <section className="panel impact-panel" aria-labelledby="impact-title">
        <h2 id="impact-title" className="impact-heading">
          <button
            className="impact-toggle"
            type="button"
            aria-expanded={impactOpen}
            aria-controls="skipped-impact-body"
            onClick={() => setImpactOpen((open) => !open)}
          >
            <span className="impact-chevron" aria-hidden="true" />
            <span className="impact-title">Atlanan Abone Etkisi</span>
            <span className="impact-count">
              {int.format(impact.skipped)} abone · {int.format(impact.affectedCount)} riskli
            </span>
          </button>
        </h2>

        <div id="skipped-impact-body" className="impact-body" hidden={!impactOpen}>
          <dl className="impact-stats">
            <div>
              <dt>Atlanan abone</dt>
              <dd className="num">{int.format(impact.skipped)}</dd>
            </div>
            <div>
              <dt>Aktif abonenin payı</dt>
              <dd className="num">{skipsShare}</dd>
            </div>
            <div>
              <dt>Ertelenen çekirdek</dt>
              <dd className="num">{fmtWeight(impact.deferredKg)}</dd>
            </div>
            <div>
              <dt>Aylık plan değeri risk altında</dt>
              <dd className="num">{money(impact.monthlyRevenueAtRisk)}</dd>
            </div>
          </dl>

          <p className="impact-lead">
            Risk skoru {int.format(RISK_FLOOR)} ve üzeri olan {int.format(impact.affectedCount)} abone
            {impact.criticalCount > 0 ? ` · ${int.format(impact.criticalCount)} yüksek risk` : ''}.
            Her satır aboneyi riskli filtreyle açar.
          </p>

          {impact.affected.length === 0 ? (
            <p className="impact-empty">Bu hafta riskli abone yok; geri kazanım listesi boş.</p>
          ) : (
            <ul className="impact-list">
              {impact.affected.map((customer) => (
                <li key={customer.id}>
                  <Link className="impact-row" to={customer.path}>
                    <span className="impact-who">
                      <span className="name">{customer.name}</span>
                      <span className="id">{customer.id} · {customer.plan}</span>
                    </span>
                    <span className="impact-signal" title={customer.signal}>{customer.signal}</span>
                    <span className={`pill ${customer.pill}`}>{int.format(customer.risk)}</span>
                    <span className="impact-go">Aboneyi aç</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="impact-foot">
            <p className="meta">
              Henüz kavrulmamış {int.format(impact.openBatches.count)} parti ·
              {' '}{fmtWeight(impact.openBatches.kg)}
            </p>
            <Link className="panel-link" to={impact.riskListPath}>Tüm riskli aboneler</Link>
          </div>
        </div>
      </section>

      <div className="toolbar">
        <div className="chips" role="group" aria-label="Parti durumu filtresi">
          {STATUSES.map((item) => (
            <button
              key={item.key}
              className="chip batch-chip"
              type="button"
              aria-pressed={status === item.key}
              onClick={() => setStatus(item.key)}
            >
              {item.label} <span className="count">{int.format(counts[item.key] ?? 0)}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
      </div>

      <p className="result-count" aria-live="polite">{int.format(rows.length)} parti</p>

      <div className="table-wrap">
        <table className="subs-table">
          <colgroup>
            <col style={{ width: '26%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '11%' }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Parti / Menşe</th>
              <th scope="col">Kavrum</th>
              <th scope="col" className="n">Kutu</th>
              <th scope="col" className="n">Miktar</th>
              <th scope="col">Durum</th>
              <th scope="col" className="n">Tarih</th>
              <th scope="col">Not</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id}>
                <td className="name-cell">
                  <div className="sub-id">
                    <span className="name">{item.origin}</span>
                    <span className="id">{item.id}</span>
                  </div>
                </td>
                <td>{item.roastLevel}</td>
                <td className="n">{int.format(item.boxes)}</td>
                <td className="n">{fmtWeight(item.kg)}</td>
                <td><StatusBadge status={item.status} label={item.statusLabel} /></td>
                <td className="n">{fmtDay(item.roastDate)}</td>
                <td>{item.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="subs-cards">
        {rows.map((item) => (
          <article className="sub-row" key={item.id}>
            <div className="sub-top">
              <div className="sub-id">
                <span className="name">{item.origin}</span>
                <span className="id">{item.id} · {item.roastLevel}</span>
              </div>
              <StatusBadge status={item.status} label={item.statusLabel} />
            </div>
            <p className="sub-meta">
              {int.format(item.boxes)} kutu · {fmtWeight(item.kg)} · {fmtDay(item.roastDate)}
            </p>
            <div className="sub-bottom">
              <span className="signal">{item.note}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
