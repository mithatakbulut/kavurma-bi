import { useCallback, useEffect, useRef, useState } from 'react';
import Charts from '../lib/charts.js';
import { fmtDay, int, signedInt } from '../lib/format.js';
import { formatChurn } from '../lib/flowStats.js';

// On narrow screens the x axis keeps one label step instead of crowding every week.
const X_LABELS = { 4: [1, 2, 3], 8: [2, 5, 7], 13: [3, 7, 10, 12] };

const NOOP = () => {};

const weekLabel = (week) => (
  `${fmtDay(week.start)} haftası: ${int.format(week.joined)} katılan, `
  + `${int.format(week.cancelled)} ayrılan, net ${signedInt(week.net)}, churn ${formatChurn(week.churnRate)}`
);

export default function FlowChart({ weeks = [], mode = 'flow', selectedStart = null, onSelect = NOOP }) {
  const chartRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [layout, setLayout] = useState(null);

  // The chart reports its plot box after every draw. The overlay buttons only
  // move when that geometry actually changes (a resize or a new window).
  const handleDraw = useCallback((next) => {
    setLayout((current) => {
      if (!current) return next;
      const same = current.width === next.width
        && current.height === next.height
        && current.padL === next.padL
        && current.padB === next.padB
        && current.padT === next.padT
        && current.band === next.band;
      return same ? current : next;
    });
  }, []);

  useEffect(() => {
    if (failed || !weeks.length) return undefined;
    const element = chartRef.current;
    if (!element) return undefined;

    setLayout(null);
    const labels = weeks.map((week) => fmtDay(week.start));
    const token = (name, fallback) => getComputedStyle(element).getPropertyValue(name).trim() || fallback;

    const draw = () => {
      try {
        const narrow = element.clientWidth < 520;
        const options = {
          labels,
          above: mode === 'net' ? 'Net artış' : 'Katılan',
          below: mode === 'net' ? 'Net kayıp' : 'Ayrılan',
          height: 240,
          xAt: narrow ? X_LABELS[weeks.length] || null : null,
          format: (value) => int.format(value),
          tickFormat: (value) => int.format(value),
          onDraw: handleDraw
        };
        if (mode === 'net') {
          Charts.diverging(element, {
            ...options,
            values: weeks.map((week) => week.net),
            aboveColour: token('--positive', '#246c46'),
            belowColour: token('--negative', '#b42318')
          });
        } else {
          Charts.diverging(element, {
            ...options,
            up: weeks.map((week) => week.joined),
            down: weeks.map((week) => week.cancelled)
          });
        }
      } catch (error) {
        console.error('Abone akışı çizilemedi:', error);
        setFailed(true);
      }
    };

    draw();
    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(draw, 160);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(resizeTimer);
    };
  }, [weeks, mode, failed, attempt, handleDraw]);

  if (!weeks.length) {
    return (
      <div className="empty-state">
        <strong>Haftalık akış verisi yok.</strong>
        <span>Seçili dönem için hafta kaydı bulunamadı.</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="empty-state">
        <strong>Grafik yüklenemedi.</strong>
        <span>Veri dosyası okunamadı.</span>
        <button
          className="row-action"
          type="button"
          onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}
        >
          Yeniden dene
        </button>
      </div>
    );
  }

  return (
    <div className="flow-chart">
      <div className="chart" ref={chartRef} />
      {layout && layout.width > 0 ? (
        <div
          className="flow-weeks"
          role="group"
          aria-label="Haftalık akış, hafta seçimi"
          style={{
            left: `${(layout.padL / layout.width) * 100}%`,
            right: 0,
            top: `${layout.padT}px`,
            height: `${Math.max(0, layout.height - layout.padT - layout.padB)}px`
          }}
        >
          {weeks.map((week) => {
            const active = week.start === selectedStart;
            const label = weekLabel(week);
            return (
              <button
                key={week.start}
                type="button"
                className="flow-week"
                aria-pressed={active}
                aria-controls="flow-detail"
                aria-label={label}
                title={label}
                onClick={() => onSelect(active ? null : week.start)}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
