import { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import data from '../data.js';
import { MessageButton, SubscriberOpen } from '../components/SubscriberActions.jsx';
import SubscriberSearch from '../components/SubscriberSearch.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fmtDay, int, money, RISK_FLOOR } from '../lib/format.js';
import { canBulkSelect } from '../lib/roles.js';
import { matchesQuery, normalizeQuery } from '../lib/searchNav.js';
import {
  buildSubscriberCsv,
  pruneSelection,
  selectionSummary,
  setAllSelected,
  subscriberCsvFileName,
  toggleSelection,
  visibleMonthlyTotal
} from '../lib/subscriberCsv.js';

const SORTERS = {
  name: (a, b) => a.name.localeCompare(b.name, 'tr'),
  plan: (a, b) => a.plan.localeCompare(b.plan, 'tr'),
  months: (a, b) => a.months - b.months,
  lastBox: (a, b) => a.lastBox.localeCompare(b.lastBox),
  signal: (a, b) => a.signal.localeCompare(b.signal, 'tr'),
  risk: (a, b) => a.risk - b.risk
};

const FILTERS = ['all', 'risk', 'healthy'];

const PLAN_NAMES = data.plans.map((plan) => plan.name);
const MIN_RISK_OPTIONS = [0, 35, 60, 80];
const MIN_MONTHS_OPTIONS = [0, 6, 12, 18, 24];

const riskCustomers = data.customers.filter((customer) => customer.risk >= RISK_FLOOR);
const healthyCustomers = data.customers.filter((customer) => customer.risk < RISK_FLOOR);

// The bulk summary shows what the selected rows are worth each month.
const PLAN_PRICE = Object.fromEntries(data.plans.map((plan) => [plan.name, plan.price]));

export default function Subscribers() {
  const { canAct, openMessage, openDrawer } = useOutletContext();
  const { session } = useAuth();
  const showToast = useToast();
  const canSelect = canBulkSelect(session.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const [sort, setSort] = useState('risk');
  const [dir, setDir] = useState('desc');
  const [selected, setSelected] = useState(() => new Set());
  const searchRef = useRef(null);
  const selectAllRef = useRef(null);

  const rawFilter = searchParams.get('filter');
  const filter = FILTERS.includes(rawFilter) ? rawFilter : 'all';
  const query = normalizeQuery(searchParams.get('q') ?? '');
  const rawPlan = searchParams.get('plan');
  const plan = PLAN_NAMES.includes(rawPlan) ? rawPlan : 'all';
  const rawMinRisk = Number.parseInt(searchParams.get('minrisk') ?? '', 10);
  const minRisk = MIN_RISK_OPTIONS.includes(rawMinRisk) ? rawMinRisk : 0;
  const rawMinMonths = Number.parseInt(searchParams.get('minmonths') ?? '', 10);
  const minMonths = MIN_MONTHS_OPTIONS.includes(rawMinMonths) ? rawMinMonths : 0;
  const hasActiveFilters = filter !== 'all' || query.trim() !== '' || plan !== 'all' || minRisk > 0 || minMonths > 0;

  useEffect(() => {
    if (rawFilter && !FILTERS.includes(rawFilter)) {
      const next = new URLSearchParams(searchParams);
      next.delete('filter');
      setSearchParams(next, { replace: true });
    }
  }, [rawFilter, searchParams, setSearchParams]);

  const rows = useMemo(() => {
    let list = data.customers.slice();
    if (filter === 'risk') list = list.filter((customer) => customer.risk >= RISK_FLOOR);
    if (filter === 'healthy') list = list.filter((customer) => customer.risk < RISK_FLOOR);
    if (plan !== 'all') list = list.filter((customer) => customer.plan === plan);
    if (minRisk > 0) list = list.filter((customer) => customer.risk >= minRisk);
    if (minMonths > 0) list = list.filter((customer) => customer.months >= minMonths);
    if (query.trim()) list = list.filter((customer) => matchesQuery(customer, query));
    const sorter = SORTERS[sort] || SORTERS.risk;
    const direction = dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => direction * sorter(a, b) || a.name.localeCompare(b.name, 'tr'));
  }, [filter, plan, minRisk, minMonths, sort, dir, query]);

  const counts = {
    all: data.customers.length,
    risk: riskCustomers.length,
    healthy: healthyCustomers.length
  };

  // Selection is scoped to the filtered list: leaving a filter drops the rows
  // that are no longer visible, so the bar never counts hidden subscribers.
  const selectedRows = useMemo(
    () => rows.filter((customer) => selected.has(customer.id)),
    [rows, selected]
  );
  const selectedCount = selectedRows.length;
  const allVisibleSelected = rows.length > 0 && selectedCount === rows.length;
  const someVisibleSelected = selectedCount > 0 && !allVisibleSelected;
  const summary = useMemo(
    () => selectionSummary(rows, selected, PLAN_PRICE),
    [rows, selected]
  );

  useEffect(() => {
    if (!canSelect) return;
    setSelected((current) => {
      if (!current.size) return current;
      const next = pruneSelection(current, rows.map((customer) => customer.id));
      return next.size === current.size ? current : next;
    });
  }, [canSelect, rows]);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  const toggleRow = (id) => {
    setSelected((current) => toggleSelection(current, id));
  };

  const toggleAllVisible = () => {
    setSelected((current) => setAllSelected(
      current,
      rows.map((customer) => customer.id),
      !allVisibleSelected
    ));
  };

  const clearSelection = () => {
    setSelected(new Set());
    // The bar unmounts with the last selection; keep keyboard focus on the
    // list's select-all control instead of dropping it to the document body.
    requestAnimationFrame(() => {
      const header = selectAllRef.current;
      if (header && header.offsetParent !== null) header.focus();
    });
  };

  const exportSelected = () => {
    if (!selectedRows.length) return;
    const blob = new Blob([buildSubscriberCsv(selectedRows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = subscriberCsvFileName(data.snapshot.date);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`${int.format(selectedRows.length)} abone CSV olarak indirildi.`);
  };

  const setFilter = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('filter');
    else params.set('filter', next);
    setSearchParams(params, { replace: true });
  };

  // The toolbar search is URL state: ?q= survives reloads and deep links, and
  // the same query is applied to the rows below.
  const setPlanParam = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('plan');
    else params.set('plan', next);
    setSearchParams(params, { replace: true });
  };

  const setMinRiskParam = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 0) params.delete('minrisk');
    else params.set('minrisk', String(next));
    setSearchParams(params, { replace: true });
  };

  const setMinMonthsParam = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 0) params.delete('minmonths');
    else params.set('minmonths', String(next));
    setSearchParams(params, { replace: true });
  };

  const setQueryParam = (next) => {
    const params = new URLSearchParams(searchParams);
    const value = normalizeQuery(next);
    if (value.trim()) params.set('q', value);
    else params.delete('q');
    setSearchParams(params, { replace: true });
  };

  const changeSort = (key) => {
    if (sort === key) {
      setDir((current) => (current === 'desc' ? 'asc' : 'desc'));
    } else {
      setSort(key);
      setDir('desc');
    }
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
    requestAnimationFrame(() => {
      const visible = [...document.querySelectorAll('[data-search-input]')]
        .find((node) => node.offsetParent !== null) || searchRef.current;
      if (visible) {
        visible.focus();
        visible.select?.();
      }
    });
  };

  const openRow = (event, customer) => {
    openDrawer(customer.id, event.currentTarget.querySelector('.row-open'));
  };

  const sortHeader = (key, label, className = '') => (
    <th scope="col" className={className} aria-sort={sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button className="th-sort" type="button" onClick={() => changeSort(key)}>
        {label}
        <svg className="sort-icon" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.5v6.5M2.4 5.4 5 8l2.6-2.6" /></svg>
      </button>
    </th>
  );

  return (
    <section className="view" aria-labelledby="subs-title">
      <div className="title-row subs-title">
        <div>
          <h1 id="subs-title">Aboneler</h1>
          <p className="view-sub">Kadıköy mutfağındaki abonelikler; risk skoruna göre izlenir.</p>
        </div>
      </div>

      <div className="toolbar">
        <SubscriberSearch
          inputRef={searchRef}
          onSelect={openDrawer}
          value={query}
          onQueryChange={setQueryParam}
          placeholder="İsim veya sinyal ara"
        />
        <div className="chips" role="group" aria-label="Abone filtresi">
          {FILTERS.map((key) => (
            <button
              key={key}
              className="chip"
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {key === 'all' ? 'Tümü' : key === 'risk' ? 'Riskli' : 'Sağlıklı'}{' '}
              <span className="count">{int.format(counts[key])}</span>
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="sub-plan">Plan</label>
        <select
          className="select"
          id="sub-plan"
          value={plan}
          onChange={(event) => setPlanParam(event.target.value)}
        >
          <option value="all">Tüm planlar ({int.format(data.customers.length)})</option>
          {PLAN_NAMES.map((name) => (
            <option key={name} value={name}>
              {name} ({int.format(data.customers.filter((c) => c.plan === name).length)})
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="sub-minrisk">Minimum risk</label>
        <select
          className="select"
          id="sub-minrisk"
          value={minRisk}
          onChange={(event) => setMinRiskParam(Number.parseInt(event.target.value, 10))}
        >
          <option value="0">Risk farketmez</option>
          {[35, 60, 80].map((threshold) => (
            <option key={threshold} value={threshold}>
              Risk ≥ {threshold} ({int.format(data.customers.filter((c) => c.risk >= threshold).length)})
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="sub-minmonths">Minimum üyelik</label>
        <select
          className="select"
          id="sub-minmonths"
          value={minMonths}
          onChange={(event) => setMinMonthsParam(Number.parseInt(event.target.value, 10))}
        >
          <option value="0">Üyelik süresi farketmez</option>
          {[6, 12, 18, 24].map((threshold) => (
            <option key={threshold} value={threshold}>
              {threshold}+ ay üyelik ({int.format(data.customers.filter((c) => c.months >= threshold).length)})
            </option>
          ))}
        </select>
        <span className="spacer" />
        <label className="sr-only" htmlFor="sub-sort">Sıralama</label>
        <select
          className="select"
          id="sub-sort"
          value={sort}
          onChange={(event) => {
            setSort(event.target.value);
            setDir('desc');
          }}
        >
          <option value="risk">Risk skoruna göre</option>
          <option value="name">İsme göre</option>
          <option value="plan">Plana göre</option>
          <option value="months">Üyelik süresine göre</option>
          <option value="lastBox">Son kutuya göre</option>
          <option value="signal">Sinyale göre</option>
        </select>
      </div>

      <p className="result-count" aria-live="polite">
        {int.format(rows.length)} abone · {money(visibleMonthlyTotal(rows, PLAN_PRICE))}/ay listeleniyor
        {hasActiveFilters && (
          <span>
            {' '}
            · filtre aktif{query.trim() ? ` (${query.trim()} araması)` : ''} (toplam:{' '}
            {int.format(data.customers.length)} abone)
          </span>
        )}
        {hasActiveFilters && (
          <>
            {' '}
            <button className="row-action" type="button" onClick={clearFilters}>
              Temizle
            </button>
          </>
        )}
      </p>

      {canSelect && selectedCount > 0 && (
        <div className="bulk-bar" aria-live="polite">
          <p className="bulk-summary">
            <span>{int.format(selectedCount)} seçili</span>
            <span className="bulk-sep" aria-hidden="true"> · </span>
            <span className="bulk-value">{money(summary.monthlyTotal)}/ay</span>
          </p>
          <div className="bulk-actions">
            <button className="btn primary" type="button" onClick={exportSelected}>
              Seçilenleri CSV İndir
            </button>
            <button className="row-action" type="button" onClick={clearSelection}>
              Seçimi Temizle
            </button>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="empty-state">
          <strong>Aramanla eşleşen abone yok.</strong>
          <span>Filtreyi temizleyip 24 abonenin tamamına bakabilirsin.</span>
          <button className="row-action" type="button" onClick={clearFilters}>Filtreyi temizle</button>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="subs-table">
              <colgroup>
                {canSelect && <col style={{ width: '32px' }} />}
                <col style={{ width: '30%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '9%' }} />
                <col />
                <col style={{ width: '7%' }} />
                <col style={{ width: '7%' }} />
              </colgroup>
              <thead>
                <tr>
                  {canSelect && (
                    <th scope="col" className="select-cell">
                      <label className="row-check" onClick={(event) => event.stopPropagation()}>
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleAllVisible}
                        />
                        <span className="sr-only">Tümünü seç (görünen liste)</span>
                      </label>
                    </th>
                  )}
                  {sortHeader('name', 'Abone')}
                  {sortHeader('plan', 'Plan')}
                  {sortHeader('months', 'Üyelik', 'n tenure-col')}
                  {sortHeader('lastBox', 'Son kutu', 'n last-col')}
                  {sortHeader('signal', 'Sinyal')}
                  {sortHeader('risk', 'Risk', 'n')}
                  <th scope="col"><span className="sr-only">Mesaj</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((customer) => (
                  <tr
                    key={customer.id}
                    className={selected.has(customer.id) ? 'is-selected' : undefined}
                    onClick={(event) => openRow(event, customer)}
                  >
                    {canSelect && (
                      <td className="select-cell" onClick={(event) => event.stopPropagation()}>
                        <label className="row-check">
                          <input
                            type="checkbox"
                            checked={selected.has(customer.id)}
                            onChange={() => toggleRow(customer.id)}
                          />
                          <span className="sr-only">{customer.name} abonesini seç</span>
                        </label>
                      </td>
                    )}
                    <td className="name-cell">
                      <SubscriberOpen customer={customer} onOpen={openDrawer}>
                        <span className="name">{customer.name}</span>
                        <span className="id">{customer.id}</span>
                      </SubscriberOpen>
                    </td>
                    <td>{customer.plan}</td>
                    <td className="n tenure-col">{int.format(customer.months)} ay</td>
                    <td className="n last-col">{fmtDay(customer.lastBox)}</td>
                    <td className="signal-cell"><span title={customer.signal}>{customer.signal}</span></td>
                    <td className="n risk-cell">{int.format(customer.risk)}</td>
                    <td className="action-cell">
                      <MessageButton customer={customer} canAct={canAct} onMessage={openMessage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="subs-cards">
            {rows.map((customer) => (
              <article
                className={`sub-row${selected.has(customer.id) ? ' is-selected' : ''}`}
                key={customer.id}
                onClick={(event) => openRow(event, customer)}
              >
                <div className="sub-top">
                  {canSelect && (
                    <label className="row-check card-check" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(customer.id)}
                        onChange={() => toggleRow(customer.id)}
                      />
                      <span className="sr-only">{customer.name} abonesini seç</span>
                    </label>
                  )}
                  <SubscriberOpen customer={customer} onOpen={openDrawer}>
                    <span className="name">{customer.name}</span>
                    <span className="id">{customer.id}</span>
                  </SubscriberOpen>
                  <span className="sub-risk" aria-label={`Risk skoru ${int.format(customer.risk)}`}>
                    {int.format(customer.risk)}
                  </span>
                </div>
                <p className="sub-meta">
                  {customer.plan} · {int.format(customer.months)} ay · son kutu {fmtDay(customer.lastBox)}
                </p>
                <div className="sub-bottom">
                  <span className="signal">{customer.signal}</span>
                  <MessageButton customer={customer} canAct={canAct} onMessage={openMessage} />
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
