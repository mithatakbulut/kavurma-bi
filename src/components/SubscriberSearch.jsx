import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { int } from '../lib/format.js';
import {
  QUICK_FILTERS,
  matchesFor,
  nextActiveIndex,
  normalizeQuery,
  subscriberSearchTarget
} from '../lib/searchNav.js';

export default function SubscriberSearch({
  onSelect,
  inputRef,
  placeholder = 'Abone ara',
  variant = 'toolbar',
  value,
  onQueryChange
}) {
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const rootRef = useRef(null);
  const fieldRef = useRef(null);
  const baseId = useId();
  const listId = `${baseId}-results`;
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  // /aboneler drives the toolbar field from ?q=, so a deep link opens with the
  // same query it was shared with. The global topbar field stays local.
  const controlled = typeof value === 'string';
  const query = controlled ? normalizeQuery(value) : draft;

  const matches = useMemo(() => matchesFor(query), [query]);
  const hasQuery = query.trim().length > 0;
  const options = hasQuery ? matches : QUICK_FILTERS;
  const activeIndex = options.length ? Math.min(active, options.length - 1) : -1;
  const activeOption = activeIndex >= 0 ? options[activeIndex] : null;
  const optionId = (option) => (
    option.label ? `${listId}-quick-${option.id}` : `${listId}-${option.id}`
  );
  const expanded = open;

  const announcement = !expanded
    ? ''
    : hasQuery
      ? (matches.length
        ? `${int.format(matches.length)} abone eşleşti. Ok tuşlarıyla gez, Enter ile aç.`
        : 'Eşleşen abone yok. Enter ile tam metin aramasına geç.')
      : 'Hızlı filtre önerileri açık. Ok tuşlarıyla gez, Enter ile uygula.';

  const setField = (node) => {
    fieldRef.current = node;
    if (typeof inputRef === 'function') inputRef(node);
    else if (inputRef) inputRef.current = node;
  };

  const updateQuery = (next) => {
    const clean = normalizeQuery(next);
    if (!controlled) setDraft(clean);
    onQueryChange?.(clean);
  };

  useEffect(() => {
    if (!controlled) setDraft('');
    setOpen(false);
    setActive(0);
  }, [pathname, controlled]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [expanded]);

  useEffect(() => {
    if (!expanded || !activeOption) return;
    document.getElementById(optionId(activeOption))?.scrollIntoView({ block: 'nearest' });
  }, [expanded, activeOption, listId]);

  const close = () => {
    setOpen(false);
    setActive(0);
  };

  const clear = () => {
    close();
    updateQuery('');
  };

  const choose = (customer) => {
    // On /aboneler the field is URL state: keep ?q= so the filtered list stays
    // behind the drawer. The global field is local and clears itself.
    if (!controlled) updateQuery('');
    close();
    // On /aboneler the view owns the drawer in the URL and preserves the
    // current filter and q. Everywhere else the global search deep-links to
    // the list with the drawer already open.
    if (pathname === '/aboneler' && onSelect) {
      onSelect(customer.id, fieldRef.current);
      return;
    }
    navigate(subscriberSearchTarget({ drawer: customer.id }));
  };

  const applyQuickFilter = (quick) => {
    if (quick.filter) {
      clear();
      navigate(subscriberSearchTarget({ filter: quick.filter }));
      return;
    }
    updateQuery(quick.query);
    setOpen(true);
    setActive(0);
    fieldRef.current?.focus();
  };

  // Enter without a highlighted subscriber keeps the typed text as a real
  // search on /aboneler instead of silently doing nothing. The toolbar field
  // already writes ?q= while typing, so only the global field navigates.
  const submitQuery = () => {
    const clean = normalizeQuery(query).trim();
    if (!clean) return;
    close();
    if (controlled) {
      fieldRef.current?.blur();
      return;
    }
    const current = new URLSearchParams(search);
    const filter = pathname === '/aboneler' ? current.get('filter') : null;
    navigate(subscriberSearchTarget({ filter, q: clean }));
    fieldRef.current?.blur();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      clear();
      event.currentTarget.blur();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!expanded) {
        setOpen(true);
        return;
      }
      if (!hasQuery && activeOption) {
        applyQuickFilter(activeOption);
        return;
      }
      if (hasQuery && matches.length && activeOption) {
        choose(activeOption);
        return;
      }
      submitQuery();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!expanded) {
        setOpen(true);
        setActive(0);
        return;
      }
      if (!options.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => nextActiveIndex(current, options.length, step));
      return;
    }
    if (event.key === 'Home' && expanded && options.length) {
      event.preventDefault();
      setActive(0);
      return;
    }
    if (event.key === 'End' && expanded && options.length) {
      event.preventDefault();
      setActive(options.length - 1);
    }
  };

  return (
    <div className={variant === 'topbar' ? 'search' : 'field-search'} role="search" ref={rootRef}>
      <label className="sr-only" htmlFor={`${listId}-input`}>Abone ara</label>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="m10.5 10.5 3 3" />
      </svg>
      <input
        id={`${listId}-input`}
        ref={setField}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={expanded && activeOption ? optionId(activeOption) : undefined}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck="false"
        data-search-input
        value={query}
        onChange={(event) => {
          updateQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => {
          setActive(0);
          setOpen(true);
        }}
        onBlur={(event) => {
          if (!rootRef.current?.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={onKeyDown}
      />
      {variant === 'topbar' && <kbd aria-hidden="true">/</kbd>}

      {expanded && (
        <div className="search-suggest">
          {!hasQuery && (
            <p className="suggest-head">
              <span className="suggest-title">Hızlı filtreler</span>
              <span className="suggest-head-hint">Yaz veya bir öneri seç</span>
            </p>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-label={hasQuery ? 'Abone sonuçları' : 'Hızlı filtre önerileri'}
            className={`suggest-list${hasQuery ? '' : ' suggest-quick-list'}`}
          >
            {hasQuery ? (
              matches.length === 0 ? (
                <li className="suggest-empty" role="presentation">
                  Eşleşen abone yok. ↵ ile “{query.trim()}” aramasına geç.
                </li>
              ) : matches.map((customer, index) => (
                <li
                  key={customer.id}
                  id={`${listId}-${customer.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className="suggest-option"
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(customer)}
                >
                  <span className="suggest-name">{customer.name}</span>
                  <span className="suggest-risk" aria-label={`Risk ${int.format(customer.risk)}`}>{int.format(customer.risk)}</span>
                  <span className="suggest-meta">
                    <span className="suggest-id">{customer.id}</span>
                    <span> · {customer.plan}</span>
                  </span>
                </li>
              ))
            ) : QUICK_FILTERS.map((quick, index) => (
              <li
                key={quick.id}
                id={`${listId}-quick-${quick.id}`}
                role="option"
                aria-selected={index === activeIndex}
                className="suggest-quick"
                title={quick.hint}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => applyQuickFilter(quick)}
              >
                <span className="suggest-quick-label">{quick.label}</span>
                <span className="suggest-quick-count" aria-hidden="true">{int.format(quick.count)}</span>
              </li>
            ))}
          </ul>
          <p className="suggest-foot">
            <span>{hasQuery ? `${int.format(matches.length)} abone` : 'Risk, ödeme ve teslimat önerileri'}</span>
            <span>↑↓ gez · ↵ aç · Esc temizle</span>
          </p>
        </div>
      )}

      <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
    </div>
  );
}
