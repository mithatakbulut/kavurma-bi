import { useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import data from '../data.js';
import CreateActionDialog from '../components/CreateActionDialog.jsx';
import { MessageButton, SubscriberOpen } from '../components/SubscriberActions.jsx';
import { fmtDay, int } from '../lib/format.js';
import {
  SORT_OPTIONS,
  categoryCounts,
  priorityOf,
  sortActions,
  summarizeActions
} from '../lib/actionQueue.js';

const CATEGORIES = [
  { key: 'all', label: 'Tümü' },
  { key: 'teslimat', label: 'Teslimat' },
  { key: 'odeme', label: 'Ödeme' },
  { key: 'geri-kazanim', label: 'Geri kazanım' }
];

const customerById = new Map(data.customers.map((customer) => [customer.id, customer]));

const StatusPill = ({ status }) => (
  status === 'resolved'
    ? <span className="pill positive">Çözümlendi</span>
    : <span className="pill neutral">Bekliyor</span>
);

const PriorityPill = ({ risk }) => {
  const band = priorityOf(risk);
  return (
    <span
      className={`pill priority prio-${band.key}`}
      title={`Risk skoru ${int.format(Number(risk) || 0)} · ${band.label} öncelik`}
    >
      {band.label}
    </span>
  );
};

export default function Actions() {
  const { actions, openMessage, openDrawer, openAction, createAction, canAct } = useOutletContext();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('risk');
  const [createOpen, setCreateOpen] = useState(false);
  const createButtonRef = useRef(null);

  const counts = useMemo(() => categoryCounts(actions, status), [actions, status]);
  const scoped = useMemo(
    () => (category === 'all' ? actions : actions.filter((item) => item.category === category)),
    [actions, category]
  );
  const summary = useMemo(() => summarizeActions(scoped), [scoped]);
  const rows = useMemo(() => sortActions(
    scoped.filter((item) => status === 'all' || item.status === status),
    { sort, customerById }
  ), [scoped, status, sort]);
  const pendingTotal = useMemo(
    () => summarizeActions(actions).pending,
    [actions]
  );
  const sortLabel = (SORT_OPTIONS.find((option) => option.key === sort) || SORT_OPTIONS[0]).label;
  const activeCategory = CATEGORIES.find((item) => item.key === category) || CATEGORIES[0];
  const categoryLabel = category === 'all' ? 'Tüm kategoriler' : activeCategory.label;
  const resolvedShare = Math.round(summary.resolvedShare * 100);

  const clearFilters = () => {
    setCategory('all');
    setStatus('all');
  };

  const openRow = (event, customer) => {
    openDrawer(customer.id, event.currentTarget.querySelector('.row-open'));
  };

  // The "Yeni aksiyon" trigger also owns focus restoration: the dialog is
  // unmounted on close, so the browser cannot return focus to it on its own.
  const closeCreate = () => {
    setCreateOpen(false);
    requestAnimationFrame(() => createButtonRef.current?.focus());
  };

  const submitCreate = (draft) => {
    const item = createAction(draft);
    if (item) closeCreate();
  };

  const actionButtons = (item, customer) => (
    <span className="row-actions">
      <button
        className="row-action accent"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          openAction(item.id, event.currentTarget);
        }}
      >
        {item.status === 'resolved' ? 'Düzenle' : 'Telafi / Çöz'}
      </button>
      <MessageButton customer={customer} canAct onMessage={openMessage} />
    </span>
  );

  return (
    <section className="view" aria-labelledby="actions-title">
      <div className="title-row subs-title">
        <div>
          <h1 id="actions-title">Aksiyonlar</h1>
          <p className="view-sub">Teslimat, ödeme ve geri kazanım kuyruğu; telafi veya çözüm kaydı ile kapatılır.</p>
        </div>
        <div className="title-actions">
          <p className="stamp">{int.format(pendingTotal)} bekleyen aksiyon</p>
          {canAct && (
            <button
              className="btn primary"
              type="button"
              ref={createButtonRef}
              onClick={() => setCreateOpen(true)}
            >
              + Yeni aksiyon
            </button>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="chips" role="group" aria-label="Kategori filtresi">
          {CATEGORIES.map((item) => (
            <button
              key={item.key}
              className="chip action-chip"
              type="button"
              aria-pressed={category === item.key}
              onClick={() => setCategory(item.key)}
            >
              {item.label} <span className="count">{int.format(counts[item.key] ?? 0)}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        <label className="sr-only" htmlFor="action-sort">Sıralama</label>
        <select
          className="select"
          id="action-sort"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.key} value={option.key}>{option.label}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="action-status">Durum filtresi</label>
        <select
          className="select"
          id="action-status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">Tüm durumlar</option>
          <option value="pending">Bekleyen</option>
          <option value="resolved">Çözümlendi</option>
        </select>
      </div>

      <div className="action-summary" role="group" aria-label={`${categoryLabel} özeti`}>
        <span className="action-summary-label">{categoryLabel}</span>
        <p className="action-summary-counts" aria-live="polite">
          <span className="action-summary-stat">
            <strong>{int.format(summary.pending)}</strong> bekleyen
          </span>
          <span className="action-summary-stat resolved">
            <strong>{int.format(summary.resolved)}</strong> çözümlendi
          </span>
        </p>
        <span
          className="action-summary-track"
          role="progressbar"
          aria-label="Çözümlenen aksiyon oranı"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={resolvedShare}
          aria-valuetext={`${int.format(summary.resolved)} / ${int.format(summary.total)} çözümlendi`}
        >
          <span className="action-summary-fill" style={{ width: `${resolvedShare}%` }} />
        </span>
      </div>

      <p className="result-count" aria-live="polite">
        {int.format(rows.length)} aksiyon · {sortLabel}
      </p>

      {rows.length === 0 ? (
        <div className="empty-state">
          <strong>Seçili filtrede aksiyon yok.</strong>
          <span>Tüm kategorileri ve durumları görmek için filtreyi sıfırlayabilirsin.</span>
          <button className="row-action" type="button" onClick={clearFilters}>Filtreyi temizle</button>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="subs-table actions-table">
              <colgroup>
                <col style={{ width: '22%' }} />
                <col style={{ width: '12%' }} />
                <col />
                <col style={{ width: '10%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '15%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Abone</th>
                  <th scope="col">Kategori</th>
                  <th scope="col">Sinyal / Çözüm</th>
                  <th scope="col">Öncelik</th>
                  <th scope="col">Durum</th>
                  <th scope="col" className="n">Hedef</th>
                  <th scope="col"><span className="sr-only">İşlem</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const customer = customerById.get(item.customerId);
                  if (!customer) return null;
                  return (
                    <tr key={item.id} onClick={(event) => openRow(event, customer)}>
                      <td className="name-cell">
                        <SubscriberOpen customer={customer} onOpen={openDrawer}>
                          <span className="name">{customer.name}</span>
                          <span className="id">{item.id} · {customer.plan}</span>
                        </SubscriberOpen>
                      </td>
                      <td>{item.categoryLabel}</td>
                      <td className="signal-cell">
                        <span title={customer.signal}>{customer.signal}</span>
                        {item.resolution && (
                          <span className="action-signal-sub">
                            {item.resolution}{item.note ? ` · ${item.note}` : ''}
                          </span>
                        )}
                      </td>
                      <td><PriorityPill risk={customer.risk} /></td>
                      <td><StatusPill status={item.status} /></td>
                      <td className="n">{fmtDay(item.due)}</td>
                      <td className="action-cell">{actionButtons(item, customer)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="subs-cards">
            {rows.map((item) => {
              const customer = customerById.get(item.customerId);
              if (!customer) return null;
              return (
                <article className="sub-row" key={item.id} onClick={(event) => openRow(event, customer)}>
                  <div className="sub-top">
                    <SubscriberOpen customer={customer} onOpen={openDrawer}>
                      <span className="name">{customer.name}</span>
                      <span className="id">{item.id} · {item.categoryLabel}</span>
                    </SubscriberOpen>
                    <span className="sub-pills">
                      <PriorityPill risk={customer.risk} />
                      <StatusPill status={item.status} />
                    </span>
                  </div>
                  <p className="sub-meta">{customer.plan} · hedef {fmtDay(item.due)}</p>
                  <div className="sub-bottom">
                    <span className="signal">{item.resolution || customer.signal}</span>
                    {actionButtons(item, customer)}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {createOpen && (
        <CreateActionDialog
          subscribers={data.customers}
          today={data.snapshot.date}
          onClose={closeCreate}
          onCreate={submitCreate}
        />
      )}
    </section>
  );
}
