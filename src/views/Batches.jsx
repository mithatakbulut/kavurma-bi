import { useState } from 'react';
import { Link } from 'react-router-dom';
import data from '../data.js';
import {
  CAPACITY_ALERT_RATIO,
  batchKpis,
  boxesToKg,
  capacityUtilization,
  skippedImpact
} from '../lib/batchCapacity.js';
import {
  BATCH_NOTE_MAX,
  BATCH_STATUS_ORDER,
  batchStatusLabel,
  batchTransition,
  canTransitionBatch,
  nextBatchStatus
} from '../lib/batchStatus.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { dateOf, fmtDay, fmtWeight, int, money, pct, RISK_FLOOR } from '../lib/format.js';
import { canManageBatches } from '../lib/roles.js';

const DASH = '\u2014';

const STATUSES = [
  { key: 'all', label: 'Tümü' },
  ...BATCH_STATUS_ORDER.map((key) => ({ key, label: batchStatusLabel(key) }))
];

const capacityKg = boxesToKg(data.roast.capacity);

const StatusBadge = ({ status, label }) => {
  const tone = status === 'roasted'
    ? 'ok'
    : status === 'roasting' || status === 'packing' ? 'warn' : 'muted';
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

// Inline roaster note: the counter tracks the draft, the field caps it at
// BATCH_NOTE_MAX, and the form stays in the row so the table does not jump.
const BatchNoteEditor = ({ batchId, surface, value, error, onChange, onSave, onCancel }) => {
  const fieldId = `batch-note-${surface}-${batchId}`;
  const countId = `${fieldId}-count`;
  const errorId = `${fieldId}-error`;
  return (
    <form
      className="batch-note-edit"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      noValidate
    >
      <label className="sr-only" htmlFor={fieldId}>{batchId} kavurma notu</label>
      <textarea
        id={fieldId}
        rows="2"
        maxLength={BATCH_NOTE_MAX}
        value={value}
        autoFocus
        spellCheck="false"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : countId}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <p className="batch-note-error" id={errorId} role="alert">{error}</p>}
      <div className="batch-note-foot">
        <span className="batch-note-count" id={countId}>{int.format(value.length)}/{BATCH_NOTE_MAX}</span>
        <span className="batch-note-buttons">
          <button className="btn primary" type="submit">Kaydet</button>
          <button className="btn" type="button" onClick={onCancel}>İptal</button>
        </span>
      </div>
    </form>
  );
};

export default function Batches() {
  const { session } = useAuth();
  const showToast = useToast();
  const role = session?.role;
  const canManage = canManageBatches(role);

  // The plan is a live in-memory copy: the KPI strip, the capacity reading and
  // the impact panel all derive from it, so one transition moves every figure.
  const [batches, setBatches] = useState(() => data.roastBatches.map((batch) => ({ ...batch })));
  const [status, setStatus] = useState('all');
  const [impactOpen, setImpactOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteError, setNoteError] = useState('');

  const kpis = batchKpis(batches);
  const utilization = capacityUtilization(batches, {
    capacityKg,
    alertRatio: CAPACITY_ALERT_RATIO
  });
  const impact = skippedImpact({
    skipped: data.roast.skipped,
    customers: data.customers,
    batches,
    plans: data.plans,
    activeSubscribers: data.snapshot.activeSubscribers
  });
  const rows = batches.filter((item) => status === 'all' || item.status === status);

  const counts = { all: kpis.count, ...kpis.byStatus };
  const skipsShare = impact.skippedShare === null ? DASH : pct.format(impact.skippedShare);
  const usedShare = utilization.percent === null ? DASH : `%${int.format(utilization.percent)}`;

  const advanceBatch = (item) => {
    const next = nextBatchStatus(item.status);
    if (!next || !canTransitionBatch(role, item.status)) return;
    setBatches((current) => current.map((row) => (
      row.id === item.id ? { ...row, status: next, statusLabel: batchStatusLabel(next) } : row
    )));
    showToast(`Parti durumu güncellendi: ${batchStatusLabel(next)}.`);
  };

  const startNoteEdit = (item) => {
    setEditingId(item.id);
    setNoteDraft(typeof item.note === 'string' ? item.note : '');
    setNoteError('');
  };

  const cancelNoteEdit = () => {
    setEditingId(null);
    setNoteDraft('');
    setNoteError('');
  };

  const saveNote = (id) => {
    const note = noteDraft.trim().slice(0, BATCH_NOTE_MAX);
    if (!note) {
      setNoteError('Not boş olamaz.');
      return;
    }
    setBatches((current) => current.map((row) => (row.id === id ? { ...row, note } : row)));
    cancelNoteEdit();
    showToast('Parti notu güncellendi.');
  };

  const noteEditor = (item, surface) => (
    <BatchNoteEditor
      batchId={item.id}
      surface={surface}
      value={noteDraft}
      error={noteError}
      onChange={(value) => {
        setNoteDraft(value);
        if (noteError) setNoteError('');
      }}
      onSave={() => saveNote(item.id)}
      onCancel={cancelNoteEdit}
    />
  );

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
          <p className="kpi-value">{int.format(kpis.boxes)}</p>
          <p className="kpi-delta">
            <span className="pos">{usedShare} doluluk</span>{' '}
            <span className="baseline">{int.format(data.roast.capacity)} kapasite</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Yeşil kahve</p>
          <p className="kpi-value">{fmtWeight(kpis.kg)}</p>
          <p className="kpi-delta"><span className="baseline">{kpis.count} aktif parti</span></p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Tamamlanan parti</p>
          <p className="kpi-value">{kpis.completedCount} / {kpis.count}</p>
          <p className="kpi-delta">
            <span className="pos">{int.format(kpis.completedBoxes)} kutu</span>{' '}
            <span className="baseline">tamamlandı</span>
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
        <table className="subs-table batches-table">
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '24%' }} />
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
            {rows.map((item) => {
              const transition = canManage ? batchTransition(item.status) : null;
              const editing = editingId === item.id;
              return (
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
                  <td>
                    <div className="batch-status">
                      <StatusBadge status={item.status} label={batchStatusLabel(item.status)} />
                      {transition && (
                        <button
                          className="row-action batch-advance"
                          type="button"
                          aria-label={`${item.id} · ${transition.action}`}
                          onClick={() => advanceBatch(item)}
                        >
                          {transition.action}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="n">{fmtDay(item.roastDate)}</td>
                  <td className="batch-note-cell">
                    {editing ? noteEditor(item, 'table') : (
                      <div className="batch-note">
                        <span className="batch-note-text">{item.note || DASH}</span>
                        {canManage && (
                          <button
                            className="row-action"
                            type="button"
                            aria-label={`${item.id} notunu düzenle`}
                            onClick={() => startNoteEdit(item)}
                          >
                            Not düzenle
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="subs-cards">
        {rows.map((item) => {
          const transition = canManage ? batchTransition(item.status) : null;
          const editing = editingId === item.id;
          return (
            <article className="sub-row" key={item.id}>
              <div className="sub-top">
                <div className="sub-id">
                  <span className="name">{item.origin}</span>
                  <span className="id">{item.id} · {item.roastLevel}</span>
                </div>
                <StatusBadge status={item.status} label={batchStatusLabel(item.status)} />
              </div>
              <p className="sub-meta">
                {int.format(item.boxes)} kutu · {fmtWeight(item.kg)} · {fmtDay(item.roastDate)}
              </p>
              {editing ? (
                <div className="batch-card-note">{noteEditor(item, 'card')}</div>
              ) : (
                <div className="sub-bottom">
                  <span className="signal">{item.note || DASH}</span>
                  {canManage && (
                    <button
                      className="row-action"
                      type="button"
                      aria-label={`${item.id} notunu düzenle`}
                      onClick={() => startNoteEdit(item)}
                    >
                      Not düzenle
                    </button>
                  )}
                </div>
              )}
              {transition && (
                <div className="batch-card-actions">
                  <button className="btn" type="button" onClick={() => advanceBatch(item)}>
                    {transition.action}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
