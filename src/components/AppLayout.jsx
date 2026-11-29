import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import data from '../data.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { DRAWER_PARAM, readDrawerParam, withoutDrawerParam, withDrawerParam } from '../lib/drawerQuery.js';
import { buildActionItem } from '../lib/actionQueue.js';
import { downloadCsv, initials } from '../lib/format.js';
import { canAddInterventionNote, ROLE_LABELS, ROLE_ORDER, roleSwitchTarget } from '../lib/roles.js';
import { normalizeQuery } from '../lib/searchNav.js';
import { buildInterventionIndex, createInterventionNote } from '../lib/subscriberRisk.js';
import BrandMark from './BrandMark.jsx';
import MessageDialog from './MessageDialog.jsx';
import SubscriberDrawer from './SubscriberDrawer.jsx';
import SubscriberSearch from './SubscriberSearch.jsx';
import ActionDialog from './ActionDialog.jsx';

const PAGE_META = {
  '/genel-bakis': { nav: 'overview', crumb: 'Genel bakış', title: 'Kavurma · Abonelik sağlığı' },
  '/aboneler': { nav: 'subscribers', crumb: 'Aboneler', title: 'Kavurma · Aboneler' },
  '/aksiyonlar': { nav: 'actions', crumb: 'Aksiyonlar', title: 'Kavurma · Aksiyonlar' },
  '/partiler': { nav: 'batches', crumb: 'Kavurma partileri', title: 'Kavurma · Kavurma partileri' }
};

const NAV_ITEMS = [
  {
    key: 'overview',
    to: '/genel-bakis',
    label: 'Genel bakış',
    icon: (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="5.5" height="5.5" rx="1" />
        <rect x="11.5" y="3" width="5.5" height="5.5" rx="1" />
        <rect x="3" y="11.5" width="5.5" height="5.5" rx="1" />
        <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1" />
      </svg>
    )
  },
  {
    key: 'subscribers',
    to: '/aboneler',
    label: 'Aboneler',
    icon: (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="8" cy="7" r="2.6" />
        <path d="M3.4 16c.5-2.6 2.4-4.1 4.6-4.1s4.1 1.5 4.6 4.1" />
        <path d="M13.1 4.7a2.6 2.6 0 0 1 0 4.8M14.8 12.2c1.2.5 2.1 1.8 2.4 3.8" />
      </svg>
    )
  },
  {
    key: 'actions',
    to: '/aksiyonlar',
    label: 'Aksiyonlar',
    actorOnly: true,
    icon: (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6.5h12M4 10h8M4 13.5h5" />
        <circle cx="15" cy="13.5" r="2.5" />
      </svg>
    )
  },
  {
    key: 'batches',
    to: '/partiler',
    label: 'Kavurma partileri',
    group: 'Üretim',
    icon: (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 7.5 10 4l5.5 3.5v5L10 16l-5.5-3.5v-5Z" />
        <path d="M4.5 7.5 10 11l5.5-3.5M10 11v5" />
      </svg>
    )
  }
];

const customerById = new Map(data.customers.map((customer) => [customer.id, customer]));

export default function AppLayout() {
  const { session, canAct, signOut, switchRole } = useAuth();
  const showToast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [actions, setActions] = useState(() => data.actions.map((item) => ({ ...item })));
  const [interventions, setInterventions] = useState(buildInterventionIndex);
  const [messageId, setMessageId] = useState(null);
  const [storedDrawerId, setStoredDrawerId] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const overlayReturn = useRef(null);
  const sidebarRef = useRef(null);
  const menuToggleRef = useRef(null);
  const menuCloseRef = useRef(null);
  const noteSeq = useRef(0);

  const pathKey = location.pathname.replace(/\/+$/, '') || '/';
  const meta = PAGE_META[pathKey] || PAGE_META['/genel-bakis'];
  const isSubscribers = pathKey === '/aboneler';

  // /aboneler owns search in ?q=. The desktop header field is the visible one
  // there, so it shares the same URL state as the (mobile) toolbar field.
  const subscriberQuery = isSubscribers
    ? normalizeQuery(new URLSearchParams(location.search).get('q') ?? '')
    : undefined;

  const setSubscriberQuery = (next) => {
    const params = new URLSearchParams(location.search);
    const value = normalizeQuery(next);
    if (value.trim()) params.set('q', value);
    else params.delete('q');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  // /aboneler owns the drawer in the URL; every other route keeps it in memory.
  const drawerId = isSubscribers ? readDrawerParam(location.search) : storedDrawerId;

  useEffect(() => {
    document.title = meta.title;
  }, [meta.title]);

  // Entering the subscriber list clears a drawer opened from another route; the
  // list's own URL is the only source of truth there.
  useEffect(() => {
    if (isSubscribers) setStoredDrawerId(null);
  }, [isSubscribers]);

  // Unknown ?drawer= values are removed without blocking the rest of the query
  // string, so a stale deep link lands on a clean subscriber list.
  useEffect(() => {
    if (!isSubscribers) return;
    const params = new URLSearchParams(location.search);
    if (params.has(DRAWER_PARAM) && !readDrawerParam(params)) {
      const next = withoutDrawerParam(params);
      navigate({ pathname: location.pathname, search: next.toString() }, { replace: true });
    }
  }, [isSubscribers, location.pathname, location.search, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setMenuOpen(false);
    const heading = document.querySelector('#main h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }, [location.pathname]);

  useEffect(() => {
    if (menuOpen) {
      document.body.classList.add('menu-locked');
      menuCloseRef.current?.focus();
    } else {
      document.body.classList.remove('menu-locked');
    }
    return () => document.body.classList.remove('menu-locked');
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        menuToggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !sidebarRef.current) return;
      const focusable = [...sidebarRef.current.querySelectorAll('a[href], button:not([disabled])')]
        .filter((node) => node.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open]')) return;
      const visible = [...document.querySelectorAll('[data-search-input]')]
        .find((node) => node.offsetParent !== null);
      if (visible) {
        event.preventDefault();
        visible.focus();
        visible.select();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const closeMenu = (restoreFocus = true) => {
    setMenuOpen(false);
    if (restoreFocus) requestAnimationFrame(() => menuToggleRef.current?.focus());
  };

  const openMenu = () => {
    if (window.matchMedia('(min-width: 861px)').matches) return;
    setMenuOpen(true);
  };

  const rememberReturn = (returnTo) => {
    const target = returnTo || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (target) overlayReturn.current = target;
  };

  const restoreReturn = () => {
    const target = overlayReturn.current;
    overlayReturn.current = null;
    requestAnimationFrame(() => {
      if (target && document.contains(target) && target.offsetParent !== null) target.focus();
    });
  };

  const openMessage = (id, returnTo) => {
    if (!messageId && !drawerId && !actionId) rememberReturn(returnTo);
    setMessageId(id);
  };

  const openDrawer = (id, returnTo) => {
    if (!messageId && !drawerId && !actionId) rememberReturn(returnTo);
    if (isSubscribers) {
      const next = withDrawerParam(location.search, id);
      navigate({ pathname: location.pathname, search: next.toString() });
    } else {
      setStoredDrawerId(id);
    }
  };

  const openAction = (id, returnTo) => {
    if (!messageId && !drawerId && !actionId) rememberReturn(returnTo);
    setActionId(id);
  };

  const closeMessage = () => {
    setMessageId(null);
    restoreReturn();
  };

  const dismissDrawer = () => {
    if (isSubscribers) {
      const params = new URLSearchParams(location.search);
      if (params.has(DRAWER_PARAM)) {
        const next = withoutDrawerParam(params);
        navigate({ pathname: location.pathname, search: next.toString() }, { replace: true });
      }
    } else {
      setStoredDrawerId(null);
    }
  };

  const closeDrawer = () => {
    dismissDrawer();
    restoreReturn();
  };

  const closeAction = () => {
    setActionId(null);
    restoreReturn();
  };

  const handleDrawerMessage = (id) => {
    dismissDrawer();
    openMessage(id);
  };

  const addInterventionNote = (customerId, text) => {
    if (!canAddInterventionNote(session.role)) return false;
    noteSeq.current += 1;
    const note = createInterventionNote({
      text,
      author: session.name,
      role: session.role,
      at: new Date().toISOString(),
      id: `note-${Date.now()}-${noteSeq.current}`
    });
    if (!note) return false;
    setInterventions((current) => ({
      ...current,
      [customerId]: [note, ...(current[customerId] || [])]
    }));
    showToast('Hızlı müdahale notu eklendi.');
    return true;
  };

  const handleActionMessage = (id) => {
    setActionId(null);
    openMessage(id);
  };

  const saveAction = (type, note) => {
    setActions((rows) => rows.map((item) => (
      item.id === actionId ? { ...item, status: 'resolved', resolution: type, note } : item
    )));
    closeAction();
    showToast('Aksiyon çözüldü olarak kaydedildi.');
  };

  // New actions are validated by the dialog and built here, against the queue
  // this layout owns, so the id always follows the highest existing number.
  const createAction = (draft) => {
    if (!canAct) return null;
    const item = buildActionItem(draft, actions);
    if (!item) return null;
    setActions((rows) => [item, ...rows]);
    showToast('Yeni aksiyon kuyruğa eklendi.');
    return item;
  };

  const reopenAction = (note) => {
    setActions((rows) => rows.map((item) => (
      item.id === actionId ? { ...item, status: 'pending', resolution: '', note } : item
    )));
    closeAction();
    showToast('Aksiyon yeniden açıldı.');
  };

  const handleExport = () => {
    if (!canAct) return;
    downloadCsv();
    showToast('CSV indirildi.');
  };

  const handleSignOut = () => {
    setMessageId(null);
    setStoredDrawerId(null);
    setActionId(null);
    setMenuOpen(false);
    signOut();
    navigate('/giris', { replace: true });
  };

  // Demo role switching stays inside the current identity. A viewer switch on
  // /aksiyonlar navigates out before the route guard can render, then confirms
  // the switch rather than reporting an unauthorized view.
  const handleRoleSwitch = (event) => {
    const role = event.target.value;
    if (role === session.role) return;
    const next = switchRole(role);
    if (!next) return;
    showToast(`Aktif rol değiştirildi: ${ROLE_LABELS[role]}`);
    const target = roleSwitchTarget(role, location.pathname);
    if (target) {
      setMessageId(null);
      setStoredDrawerId(null);
      setActionId(null);
      setMenuOpen(false);
      navigate(target, { replace: true });
    }
  };

  const messageCustomer = messageId ? customerById.get(messageId) : null;
  const drawerCustomer = drawerId ? customerById.get(drawerId) : null;
  const currentAction = actionId ? actions.find((item) => item.id === actionId) : null;
  const actionCustomer = currentAction ? customerById.get(currentAction.customerId) : null;
  const avatar = initials(session.name);

  return (
    <>
      <a className="skip-link" href="#main">İçeriğe geç</a>

      <div className="app">
        <aside className={`sidebar${menuOpen ? ' open' : ''}`} id="sidebar" aria-label="Ana gezinme" ref={sidebarRef}>
          <button
            className="sidebar-close"
            type="button"
            aria-label="Menüyü kapat"
            ref={menuCloseRef}
            onClick={() => closeMenu()}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>

          <div className="brand">
            <BrandMark />
            <div>
              <span className="brand-name">Kavurma</span>
              <span className="brand-scope">Kadıköy · İstanbul</span>
            </div>
          </div>

          <nav className="nav" aria-label="Bölümler">
            <p className="group-label">İzleme</p>
            {NAV_ITEMS.filter((item) => !item.actorOnly || canAct).map((item) => (
              <Fragment key={item.key}>
                {item.group && <p className="group-label">{item.group}</p>}
                <NavLink
                  className="nav-item"
                  to={item.to}
                  onClick={() => closeMenu(false)}
                >
                  {item.icon}
                  {item.label}
                </NavLink>
              </Fragment>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="user">
              <span className="avatar lg" aria-hidden="true">{avatar}</span>
              <div className="user-copy">
                <strong>{session.name}</strong>
                <span>{session.title}</span>
              </div>
            </div>
            <label className="role-switch" htmlFor="active-role">
              <span className="role-switch-label">Rol</span>
              <select
                className="select role-switch-select"
                id="active-role"
                value={session.role}
                onChange={handleRoleSwitch}
              >
                {ROLE_ORDER.map((role) => (
                  <option value={role} key={role}>{ROLE_LABELS[role]}</option>
                ))}
              </select>
            </label>
            <button className="signout" type="button" onClick={handleSignOut}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 6V4.5A1.5 1.5 0 0 0 10.5 3h-5A1.5 1.5 0 0 0 4 4.5v11A1.5 1.5 0 0 0 5.5 17h5a1.5 1.5 0 0 0 1.5-1.5V14" />
                <path d="M8.5 10h8M14 7.5l2.5 2.5-2.5 2.5" />
              </svg>
              Çıkış yap
            </button>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <button
              className="menu-toggle"
              type="button"
              aria-controls="sidebar"
              aria-expanded={menuOpen}
              aria-label="Menüyü aç"
              ref={menuToggleRef}
              onClick={openMenu}
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14" /></svg>
            </button>

            <Link className="mobile-brand" to="/genel-bakis" aria-label="Kavurma, genel bakışa dön">
              <BrandMark className="" />
              <span>Kavurma</span>
            </Link>

            <nav className="crumbs" aria-label="Konum">
              <span>Kavurma Roasters</span>
              <span className="sep" aria-hidden="true">/</span>
              <span className="current">{meta.crumb}</span>
            </nav>

            <SubscriberSearch
              variant="topbar"
              onSelect={openDrawer}
              value={subscriberQuery}
              onQueryChange={isSubscribers ? setSubscriberQuery : undefined}
            />

            <div className="topbar-actions">
              {canAct && (
                <button className="btn export" type="button" data-export title="Haftalık akışı ve abone listesini CSV olarak indir" onClick={handleExport}>
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 2.5v7M5 7l3 3 3-3M2.5 11.5v1.2a.8.8 0 0 0 .8.8h9.4a.8.8 0 0 0 .8-.8v-1.2" />
                  </svg>
                  <span className="export-text">CSV indir</span>
                </button>
              )}
              <span className="avatar" role="img" aria-label={session.name}>{avatar}</span>
            </div>
          </header>

          <main className="sheet" id="main">
            <Outlet context={{ actions, openMessage, openDrawer, openAction, createAction, canAct }} />
          </main>
        </div>
      </div>

      {messageCustomer && (
        <MessageDialog customer={messageCustomer} onClose={closeMessage} />
      )}

      {drawerCustomer && (
        <SubscriberDrawer
          key={drawerCustomer.id}
          customer={drawerCustomer}
          canAct={canAct}
          canNote={canAddInterventionNote(session.role)}
          notes={interventions[drawerCustomer.id] || []}
          onAddNote={addInterventionNote}
          onClose={closeDrawer}
          onMessage={handleDrawerMessage}
        />
      )}

      {currentAction && actionCustomer && (
        <ActionDialog
          action={currentAction}
          customer={actionCustomer}
          onClose={closeAction}
          onSave={saveAction}
          onReopen={reopenAction}
          onMessage={handleActionMessage}
        />
      )}
    </>
  );
}
