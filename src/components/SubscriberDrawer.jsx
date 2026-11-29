import { useEffect, useRef, useState } from 'react';
import { copyText, fmtAgo, fmtDay, int, riskLevel } from '../lib/format.js';
import { ROLE_LABELS } from '../lib/roles.js';
import { NOTE_MAX, fmtNoteTime, riskBreakdown, riskRationale } from '../lib/subscriberRisk.js';
import { useToast } from '../context/ToastContext.jsx';

const TABS = [
  { id: 'overview', label: 'Özet' },
  { id: 'risk', label: 'Risk & Müdahale' }
];

export default function SubscriberDrawer({
  customer,
  canAct,
  canNote,
  notes = [],
  onAddNote,
  onClose,
  onMessage
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const tabRefs = useRef([]);
  const noteRef = useRef(null);
  const [tab, setTab] = useState('overview');
  const [copied, setCopied] = useState(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const showToast = useToast();

  const level = riskLevel(customer.risk);
  const breakdown = riskBreakdown(customer);
  const rationale = riskRationale(customer);
  const noteId = `quick-note-${customer.id}`;
  const noteCountId = `${noteId}-count`;
  const noteErrorId = `${noteId}-error`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    if (copied === null) return undefined;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const close = () => dialogRef.current?.close();

  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget) close();
  };

  const handleCopy = async () => {
    const ok = await copyText(customer.email);
    setCopied(ok);
    showToast(ok ? 'E-posta panoya kopyalandı.' : 'E-posta kopyalanamadı.');
  };

  const selectTab = (next) => {
    setTab(next);
    const index = TABS.findIndex((item) => item.id === next);
    if (index >= 0) tabRefs.current[index]?.focus();
  };

  const handleTabKeyDown = (event) => {
    const index = TABS.findIndex((item) => item.id === tab);
    let next = null;
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectTab(TABS[next].id);
  };

  const handleNote = (event) => {
    event.preventDefault();
    const saved = onAddNote?.(customer.id, note);
    if (!saved) {
      setNoteError('Not boş olamaz ya da 280 karakteri aşıyor.');
      noteRef.current?.focus();
      return;
    }
    setNote('');
    setNoteError('');
    noteRef.current?.focus();
  };

  return (
    <dialog
      className="sheet-dialog detail-drawer"
      ref={dialogRef}
      aria-labelledby="drawer-name"
      aria-describedby="drawer-meta"
      onClose={onClose}
      onClick={handleBackdrop}
    >
      <div className="dialog-inner detail-inner">
        <header className="dialog-head">
          <div>
            <h2 id="drawer-name">{customer.name}</h2>
            <p className="meta" id="drawer-meta">{customer.id} · {customer.plan}</p>
          </div>
          <button className="icon-btn" type="button" aria-label="Abone detayını kapat" ref={closeRef} onClick={close}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </header>

        <div className="detail-tabs" role="tablist" aria-label="Abone detayı">
          {TABS.map((item, index) => (
            <button
              key={item.id}
              className="detail-tab"
              id={`drawer-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`drawer-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              ref={(node) => { tabRefs.current[index] = node; }}
              onClick={() => selectTab(item.id)}
              onKeyDown={handleTabKeyDown}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="detail-panel"
          id="drawer-panel-overview"
          role="tabpanel"
          aria-labelledby="drawer-tab-overview"
          tabIndex={0}
          hidden={tab !== 'overview'}
        >
          <div className="detail-risk" data-level={level.level}>
            <div className="detail-risk-head">
              <p className="detail-risk-label">Risk skoru</p>
              <span className={`pill ${level.pill}`}>{level.label}</span>
            </div>
            <p className="detail-risk-score"><span>{int.format(customer.risk)}</span><small>/100</small></p>
            <span className="detail-track" aria-hidden="true">
              <i style={{ width: `${Math.min(100, Math.max(2, customer.risk))}%` }} />
            </span>
          </div>

          <dl className="detail-list">
            <dt>Plan</dt>
            <dd>{customer.plan}</dd>
            <dt>Üyelik</dt>
            <dd>{int.format(customer.months)} ay</dd>
            <dt>Son kutu</dt>
            <dd>{fmtDay(customer.lastBox)} · {fmtAgo(customer.lastBox)}</dd>
            <dt>Sinyal</dt>
            <dd>{customer.signal}</dd>
            <dt>E-posta</dt>
            <dd><a className="detail-mail" href={`mailto:${customer.email}`}>{customer.email}</a></dd>
            <dt>Abone no</dt>
            <dd className="mono">{customer.id}</dd>
          </dl>

          <div className="dialog-actions detail-actions">
            <button className="btn" type="button" onClick={handleCopy} disabled={copied !== null}>
              {copied === true ? 'Kopyalandı' : copied === false ? 'Kopyalanamadı' : 'E-postayı kopyala'}
            </button>
            {canAct && (
              <button className="btn primary" type="button" onClick={() => onMessage(customer.id)}>
                Mesaj hazırla
              </button>
            )}
          </div>
          <p className="dialog-hint">
            Risk skoru 35 ve üzeri aboneler riskli listesinde izlenir; detaylar demo verisinden gelir.
          </p>
        </div>

        <div
          className="detail-panel risk-panel"
          id="drawer-panel-risk"
          role="tabpanel"
          aria-labelledby="drawer-tab-risk"
          tabIndex={0}
          hidden={tab !== 'risk'}
        >
          <section className="risk-section" aria-labelledby="risk-breakdown-title">
            <div className="risk-section-head">
              <h3 id="risk-breakdown-title">Risk skoru dağılımı</h3>
              <span className="risk-section-note">toplam {int.format(customer.risk)}/100</span>
            </div>
            <ul className="risk-factors">
              {breakdown.map((factor) => (
                <li className="risk-factor" key={factor.key}>
                  <div className="risk-factor-head">
                    <span className="risk-factor-label">{factor.label}</span>
                    <span className="risk-factor-points">{int.format(factor.points)} puan</span>
                  </div>
                  <span className="risk-factor-track" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(2, factor.points))}%` }} />
                  </span>
                  <p className="risk-factor-detail">{factor.detail}</p>
                </li>
              ))}
            </ul>
            <p className="risk-model-note">Demo modeli: sinyal %55, teslimat %25, üyelik %12, etkileşim %8.</p>
          </section>

          <section className="risk-section risk-rationale" aria-labelledby="risk-rationale-title">
            <h3 id="risk-rationale-title">Sinyal gerekçesi</h3>
            <ul>
              {rationale.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </section>

          <section className="risk-section" aria-labelledby="risk-log-title">
            <div className="risk-section-head">
              <h3 id="risk-log-title">Müdahale günlüğü</h3>
              <span className="risk-section-note">{int.format(notes.length)} kayıt</span>
            </div>

            {notes.length > 0 ? (
              <ol className="detail-log" aria-live="polite">
                {notes.map((entry) => (
                  <li className="detail-log-item" key={entry.id}>
                    <div className="detail-log-head">
                      <span className="detail-log-author">
                        {entry.author}
                        <span className="detail-log-role">{ROLE_LABELS[entry.role] || entry.role}</span>
                      </span>
                      <time className="detail-log-time" dateTime={entry.at}>{fmtNoteTime(entry.at)}</time>
                    </div>
                    <p className="detail-log-text">{entry.text}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="detail-log-empty">Bu abone için henüz müdahale kaydı yok.</p>
            )}

            {canNote ? (
              <form className="note-form" onSubmit={handleNote} noValidate>
                <label htmlFor={noteId}>Hızlı Müdahale Notu</label>
                <textarea
                  id={noteId}
                  ref={noteRef}
                  rows="3"
                  maxLength={NOTE_MAX}
                  placeholder="Örn. Kargo takibi paylaşıldı, 24 Kasım kutusu ayrıldı."
                  spellCheck="false"
                  value={note}
                  aria-invalid={noteError ? 'true' : undefined}
                  aria-describedby={noteError ? noteErrorId : noteCountId}
                  onChange={(event) => {
                    setNote(event.target.value);
                    if (noteError) setNoteError('');
                  }}
                />
                {noteError && <p className="note-error" id={noteErrorId} role="alert">{noteError}</p>}
                <div className="note-form-foot">
                  <span className="note-count" id={noteCountId}>{int.format(note.length)}/{NOTE_MAX}</span>
                  <button className="btn primary" type="submit">Notu ekle</button>
                </div>
              </form>
            ) : (
              <p className="note-readonly">
                İzleyici rolü müdahale günlüğünü okuyabilir; not ekleme ve mesaj hazırlama
                yalnızca yönetici ve operasyon rollerinde açıktır.
              </p>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
