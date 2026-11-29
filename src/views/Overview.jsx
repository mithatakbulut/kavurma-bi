import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import data from '../data.js';
import FlowChart from '../components/FlowChart.jsx';
import { MessageButton, SubscriberOpen } from '../components/SubscriberActions.jsx';
import {
  dateOf, dec1, fmtDay, fmtNextRoast, fold, int, money, pct, signedInt, signedMoney
} from '../lib/format.js';
import {
  findWeek, flowNote, formatChurn, keepWeekInWindow, netTone, summarizeFlow, weekRangeLabel, weeksWithStats
} from '../lib/flowStats.js';
import {
  DEFAULT_SORT,
  SORT_OPTIONS,
  formatChannelPct,
  sortChannels,
  summarizeChannels,
  tenureMonths
} from '../lib/channelStats.js';

const CHANNEL_METRICS = {
  subscribers: { unit: 'abone', value: (channel) => int.format(channel.value) },
  share: { unit: 'pay', value: (channel) => formatChannelPct(channel.share) },
  churn: { unit: 'kayıp', value: (channel) => formatChannelPct(channel.churnRate) }
};

const channelDetailId = (label) => `channel-detail-${fold(label).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

const fmtTenure = (months) => (Number.isFinite(months) ? dec1.format(months) : '\u2014');

export default function Overview() {
  const { canAct, openMessage, openDrawer } = useOutletContext();
  const { totals, snapshot } = data;
  const [period, setPeriod] = useState(8);
  const [mode, setMode] = useState('flow');
  const [selectedStart, setSelectedStart] = useState(null);
  const [channelSort, setChannelSort] = useState(DEFAULT_SORT);
  const [openChannel, setOpenChannel] = useState(null);

  const mrrDelta = snapshot.mrr - snapshot.priorMrr;
  const churnNow = Math.round(totals.churn * 1000) / 10;
  const churnPrior = Math.round(totals.priorChurn * 1000) / 10;
  const churnDelta = Math.round((churnNow - churnPrior) * 10) / 10;
  const churnWord = churnDelta === 0
    ? 'değişmedi'
    : `${dec1.format(Math.abs(churnDelta))} puan ${churnDelta > 0 ? 'arttı' : 'azaldı'}`;

  const last4 = data.weeks.slice(-4).map((week) => week.cancelled);
  const riskCustomers = data.atRisk;
  const flowWeeks = useMemo(
    () => weeksWithStats(data.weeks, snapshot.activeSubscribers),
    [snapshot.activeSubscribers]
  );
  const windowWeeks = useMemo(() => flowWeeks.slice(-period), [flowWeeks, period]);
  const flowSummary = useMemo(() => summarizeFlow(windowWeeks), [windowWeeks]);
  const selected = findWeek(windowWeeks, selectedStart);

  const channelRows = useMemo(() => sortChannels(data.channels, channelSort), [channelSort]);
  const channelHealth = useMemo(() => summarizeChannels(data.channels), []);
  const channelMax = channelRows.reduce((max, channel) => Math.max(max, channel.value), 0);
  const channelMetric = CHANNEL_METRICS[channelSort] ?? CHANNEL_METRICS[DEFAULT_SORT];

  const planShares = data.plans.map((plan) => plan.subscribers / totals.totalSubs);
  const planColors = ['var(--accent)', 'var(--text)', 'var(--chart-muted)'];
  const roastPct = Math.round(totals.boxesPct * 100);

  const handleRow = (event, customer) => {
    openDrawer(customer.id, event.currentTarget.querySelector('.row-open'));
  };

  // Escape returns the chart to the period summary, even when focus has moved
  // away from the week buttons.
  useEffect(() => {
    if (!selectedStart) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelectedStart(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedStart]);

  // The channel inspector closes on Escape from anywhere, matching the chart
  // above; the row's own handler takes precedence and restores focus first.
  useEffect(() => {
    if (!openChannel) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setOpenChannel(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openChannel]);

  const changePeriod = (size) => {
    setPeriod(size);
    setSelectedStart((current) => keepWeekInWindow(flowWeeks.slice(-size), current));
  };

  const toggleChannel = (label) => {
    setOpenChannel((current) => (current === label ? null : label));
  };

  // Escape closes the open channel even when focus has moved into its detail
  // panel; hand focus back to the row that owns it so the next Tab continues
  // from there. preventDefault keeps the chart's own Escape handler quiet.
  const handleChannelKey = (event, label) => {
    if (event.key !== 'Escape' || openChannel !== label) return;
    event.preventDefault();
    const row = event.currentTarget.querySelector('.channel-row');
    const focusInDetail = event.currentTarget.contains(document.activeElement)
      && document.activeElement !== row;
    setOpenChannel(null);
    if (row && focusInDetail) row.focus();
  };

  return (
    <section className="view" aria-labelledby="overview-title">
      <div className="title-row">
        <div>
          <h1 id="overview-title">Abonelik sağlığı</h1>
          <p className="finding">
            Büyüme sürüyor; iptaller son dört haftada <strong>{int.format(last4[0])}</strong>’dan <strong>{int.format(last4[last4.length - 1])}</strong>’e çıktı.
          </p>
        </div>
        <div className="title-actions">
          <p className="stamp">
            {fmtDay(snapshot.date)} {dateOf(snapshot.date).getFullYear()}, {snapshot.time} itibarıyla
          </p>
          <Link className="btn primary" to="/aboneler?filter=risk">
            Riskli <span>{int.format(riskCustomers.length)}</span> aboneye ulaş
          </Link>
        </div>
      </div>

      <div className="kpis" aria-label="Son dört haftanın özeti">
        <div className="kpi lead">
          <p className="kpi-label">Aylık yinelenen gelir</p>
          <p className="kpi-value">{money(snapshot.mrr)}</p>
          <p className="kpi-delta">
            <span className={mrrDelta >= 0 ? 'pos' : 'neg'}>{signedMoney(mrrDelta)}</span>{' '}
            <span className="baseline">son 4 hafta</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Aktif abone</p>
          <p className="kpi-value">{int.format(snapshot.activeSubscribers)}</p>
          <p className="kpi-delta">
            <span className={totals.last4.net >= 0 ? 'pos' : 'neg'}>{signedInt(totals.last4.net)}</span>{' '}
            <span className="baseline">son 4 hafta</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Yeni abone</p>
          <p className="kpi-value">{int.format(totals.last4.joined)}</p>
          <p className="kpi-delta">
            <span className={totals.last4.joined - totals.prior4.joined >= 0 ? 'pos' : 'neg'}>
              {signedInt(totals.last4.joined - totals.prior4.joined)}
            </span>{' '}
            <span className="baseline">son 4 hafta</span>
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Aylık churn</p>
          <p className="kpi-value">{pct.format(totals.churn)}</p>
          <p className="kpi-delta">
            <span className={churnDelta > 0 ? 'neg' : churnDelta < 0 ? 'pos' : ''}>{churnWord}</span>{' '}
            <span className="sep" aria-hidden="true">·</span>{' '}
            <span className="baseline">önceki 4 hafta {pct.format(totals.priorChurn)}</span>
          </p>
        </div>
      </div>

      <div className="dash-grid">
        <section className="panel chart-panel span-8" aria-labelledby="flow-title">
          <div className="panel-head chart-head">
            <div>
              <h2 id="flow-title">Abone akışı</h2>
              <p className="meta">
                {mode === 'net' ? 'Haftalık net abone değişimi ve churn' : 'Haftalık katılan ve ayrılan'}
              </p>
            </div>
            <div className="chart-controls">
              <div className="segmented" role="group" aria-label="Grafik görünümü">
                <button type="button" aria-pressed={mode === 'flow'} onClick={() => setMode('flow')}>
                  Katılım / İptal
                </button>
                <button type="button" aria-pressed={mode === 'net'} onClick={() => setMode('net')}>
                  Net Büyüme
                </button>
              </div>
              <div className="segmented" role="group" aria-label="Grafik dönemi">
                {[4, 8, 13].map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={period === size}
                    onClick={() => changePeriod(size)}
                  >
                    {size} hafta
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="chart-summary">
            Son {int.format(period)} haftada net{' '}
            <strong className={netTone(flowSummary.net)}>{signedInt(flowSummary.net)}</strong> abone
            {mode === 'net' ? (
              <>
                {' '}· dönem churn <strong>{formatChurn(flowSummary.churnRate)}</strong>
                {flowSummary.meanWeeklyChurn == null ? null : (
                  <> · haftalık ort. <strong>{formatChurn(flowSummary.meanWeeklyChurn)}</strong></>
                )}
              </>
            ) : (
              <>
                {' '}· <strong>{int.format(flowSummary.joined)}</strong> katılım,{' '}
                <strong>{int.format(flowSummary.cancelled)}</strong> iptal
              </>
            )}
          </p>
          <FlowChart
            weeks={windowWeeks}
            mode={mode}
            selectedStart={selectedStart}
            onSelect={setSelectedStart}
          />
          <div className="flow-detail" id="flow-detail" aria-live="polite" aria-atomic="true">
            <div className="flow-detail-head">
              <p className="flow-detail-title">
                <strong>{selected ? weekRangeLabel(selected.start) : 'Dönem özeti'}</strong>
                <span className="flow-detail-mode">
                  {selected ? (mode === 'net' ? 'Net Büyüme' : 'Katılım / İptal') : `${int.format(period)} hafta`}
                </span>
              </p>
              {selected ? (
                <button type="button" className="row-action flow-detail-clear" onClick={() => setSelectedStart(null)}>
                  Seçimi temizle
                </button>
              ) : null}
            </div>
            {selected ? (
              <>
                <dl className="flow-detail-stats">
                  <div><dt>Katılan</dt><dd>{int.format(selected.joined)}</dd></div>
                  <div><dt>Ayrılan</dt><dd>{int.format(selected.cancelled)}</dd></div>
                  <div><dt>Net</dt><dd className={netTone(selected.net)}>{signedInt(selected.net)}</dd></div>
                  <div><dt>Haftalık churn</dt><dd>{formatChurn(selected.churnRate)}</dd></div>
                </dl>
                <p className="flow-detail-note">{flowNote(selected, flowSummary)}</p>
              </>
            ) : (
              <>
                <dl className="flow-detail-stats">
                  <div><dt>Katılan</dt><dd>{int.format(flowSummary.joined)}</dd></div>
                  <div><dt>Ayrılan</dt><dd>{int.format(flowSummary.cancelled)}</dd></div>
                  <div><dt>Net</dt><dd className={netTone(flowSummary.net)}>{signedInt(flowSummary.net)}</dd></div>
                  <div><dt>Dönem churn</dt><dd>{formatChurn(flowSummary.churnRate)}</dd></div>
                </dl>
                <p className="flow-detail-note">
                  Haftalık ayrıntı için grafikte bir sütuna tıklayın veya Tab ile gezinip Enter’a basın.
                  Seçimi aynı haftaya tıklayarak ya da Esc ile temizleyin.
                </p>
              </>
            )}
          </div>
          <p className="chart-source">Kaynak: Kavurma abonelik veritabanı</p>
        </section>

        <div className="rail span-4">
          <section className="panel plan-panel" aria-labelledby="plan-title">
            <div className="panel-head">
              <div>
                <h2 id="plan-title">Plan dağılımı</h2>
                <p className="meta">Aboneye göre</p>
              </div>
            </div>
            <div className="plan-list">
              <div className="plan-share" aria-hidden="true">
                {data.plans.map((plan, index) => (
                  <span
                    key={plan.name}
                    style={{ width: `${(planShares[index] * 100).toFixed(2)}%`, background: planColors[index] }}
                  />
                ))}
              </div>
              <div className="plan-legend">
                {data.plans.map((plan, index) => (
                  <div className="plan-row" key={plan.name}>
                    <span className="plan-swatch" style={{ background: planColors[index] }} aria-hidden="true" />
                    <span className="plan-name">{plan.name}</span>
                    <span className="plan-count">{int.format(plan.subscribers)} <small>abone</small></span>
                    <span className="plan-percent">{pct.format(planShares[index])}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="panel roast-panel" aria-labelledby="roast-title">
            <div className="panel-head">
              <div>
                <h2 id="roast-title">Kavurma planı</h2>
                <p className="meta">{fmtNextRoast(data.roast.nextRoast)}</p>
              </div>
            </div>
            <div className="roast-head">
              <span className="roast-figure num">
                {int.format(data.roast.boxes)} <small>/ {int.format(data.roast.capacity)} kutu</small>
              </span>
              <span className="roast-pct num">%{roastPct}</span>
            </div>
            <span className="capacity" aria-hidden="true">
              <i style={{ width: `${Math.min(100, totals.boxesPct * 100).toFixed(1)}%` }} />
            </span>
            <p className="roast-note">{int.format(data.roast.skipped)} abone bu haftayı atladı</p>
          </section>
        </div>

        <section className="panel risk-panel span-8" aria-labelledby="risk-title">
          <div className="panel-head">
            <div>
              <h2 id="risk-title">Riskli aboneler</h2>
              <p className="meta">Risk skoruna göre</p>
            </div>
            <Link className="panel-link" to="/aboneler?filter=risk">Tümünü gör</Link>
          </div>
          <div className="risk-list">
            <div className="risk-head" aria-hidden="true">
              <span>Abone</span>
              <span>Sinyal</span>
              <span className="num">Risk</span>
              <span className="head-action" />
            </div>
            <div>
              {riskCustomers.slice(0, 4).map((customer) => (
                <div
                  className="risk-row"
                  key={customer.id}
                  onClick={(event) => handleRow(event, customer)}
                >
                  <div className="who">
                    <SubscriberOpen customer={customer} onOpen={openDrawer}>
                      <span className="name">{customer.name}</span>
                      <span className="sub">{customer.plan} · {int.format(customer.months)} ay</span>
                    </SubscriberOpen>
                  </div>
                  <span className="signal" title={customer.signal}>{customer.signal}</span>
                  <span className="risk-rank">{int.format(customer.risk)}</span>
                  <MessageButton customer={customer} canAct={canAct} onMessage={openMessage} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel channels-panel span-4" aria-labelledby="channels-title">
          <div className="panel-head">
            <div>
              <h2 id="channels-title">Abone kaynağı</h2>
              <p className="meta">
                Son 4 hafta · {int.format(totals.channelsTotal)} yeni abone
              </p>
            </div>
          </div>
          <div className="segmented channel-sort" role="group" aria-label="Kanalları sırala">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={channelSort === option.key}
                onClick={() => setChannelSort(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="channel-list">
            {channelRows.map((channel) => {
              const open = openChannel === channel.label;
              const detailId = channelDetailId(channel.label);
              return (
                <div
                  className={open ? 'channel-item is-open' : 'channel-item'}
                  key={channel.label}
                  onKeyDown={(event) => handleChannelKey(event, channel.label)}
                >
                  <button
                    type="button"
                    className="channel-row"
                    aria-expanded={open}
                    aria-controls={detailId}
                    onClick={() => toggleChannel(channel.label)}
                  >
                    <span className="channel-line">
                      <span className="channel-label">{channel.label}</span>
                      <span className="channel-metric">
                        <span className="channel-value">
                          {channelMetric.value(channel)}
                          <span className="sr-only"> {channelMetric.unit}</span>
                        </span>
                        <span className="channel-toggle" aria-hidden="true" />
                      </span>
                    </span>
                    <span className="channel-track" aria-hidden="true">
                      <i style={{ width: `${(channelMax > 0 ? channel.value / channelMax * 100 : 0).toFixed(1)}%` }} />
                    </span>
                  </button>
                  <div className="channel-detail" id={detailId} hidden={!open}>
                    <p className="channel-detail-stats">
                      <span className="channel-stat">
                        <span className="channel-stat-value">{formatChannelPct(channel.share)}</span>
                        {' '}pay
                      </span>
                      <span className="sep" aria-hidden="true">·</span>
                      <span className="channel-stat">
                        <span className="channel-stat-value">{formatChannelPct(channel.churnRate)}</span>
                        {' '}kayıp
                      </span>
                    </p>
                    <p className="channel-detail-note">
                      {int.format(channel.lost)} abone kaybı bekleniyor · ort.{' '}
                      {fmtTenure(tenureMonths(channel.churnRate))} ay elde tutma
                    </p>
                    <Link className="panel-link channel-detail-link" to="/aboneler?filter=risk">
                      Riskli aboneleri incele
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="channel-health">
            <p>
              Elde tutma <strong>{formatChannelPct(channelHealth.retentionRate)}</strong>{' '}
              <span className="sep" aria-hidden="true">·</span>{' '}
              ort. <strong>{fmtTenure(channelHealth.averageTenureMonths)} ay</strong>
            </p>
            {channelHealth.focus ? (
              <p>
                Öncelik <strong>{channelHealth.focus.label}</strong>{' '}
                <span className="sep" aria-hidden="true">·</span>{' '}
                {formatChannelPct(channelHealth.focus.churnRate)} kayıp
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </section>
  );
}
