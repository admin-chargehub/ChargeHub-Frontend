/** Shell and routes of the Super Admin portal. Loaded on demand from App.tsx. */

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { isOperator } from "@/auth/home";
import {
  AuditIcon,
  BellIcon,
  BoltIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
  GaugeIcon,
  GridIcon,
  LockIcon,
  MenuIcon,
  ReportsIcon,
  SearchIcon,
  SettingsIcon,
  StationsIcon,
  SystemIcon,
  TagIcon,
  UsersIcon,
  WarnIcon,
} from "@/components/icons";
import SplashScreen from "@/components/SplashScreen";
import { ThemeToggleButton } from "@/components/ThemeToggle";
import ForcePasswordChange from "@/ops/ForcePasswordChange";
import { ErrorState, initials } from "@/ops/ui";
import { ApprovalsPage, PermissionsPage, TeamPage } from "@/super/Access";
import { portal, type PortalMe } from "@/super/api";
import { ConfigPage, ReleasesPage, ScreensPage } from "@/super/Control";
import { DevicesPage, HubsPage, IncidentsPage, MaintenancePage } from "@/super/Operations";
import { DashboardPage, MonitoringPage } from "@/super/Overview";
import { AuditPage, IntegrationsPage } from "@/super/Security";
import { MfaSetup } from "@/super/SuperAuth";
import { usePortal } from "@/super/ui";
import "@/super/super.css";

interface Item {
  path: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  /** Null: everyone in the portal. */
  area: string | null;
  page: ReactNode;
}

const GROUPS: [string, Item[]][] = [
  ["Overview", [
    { path: "", label: "Dashboard", Icon: GaugeIcon, area: "dashboard", page: <DashboardPage /> },
  ]],
  ["Access management", [
    { path: "team", label: "Team & Roles", Icon: UsersIcon, area: "team", page: <TeamPage /> },
    { path: "permissions", label: "Permissions", Icon: LockIcon, area: "permissions", page: <PermissionsPage /> },
    { path: "approvals", label: "Approvals", Icon: CheckIcon, area: null, page: <ApprovalsPage /> },
  ]],
  ["System operations", [
    { path: "hubs", label: "Network & Hubs", Icon: StationsIcon, area: "network", page: <HubsPage /> },
    { path: "devices", label: "Devices & Diagnostics", Icon: BoltIcon, area: "devices", page: <DevicesPage /> },
    { path: "maintenance", label: "Maintenance", Icon: SettingsIcon, area: "maintenance", page: <MaintenancePage /> },
    { path: "monitoring", label: "System Monitoring", Icon: ReportsIcon, area: "monitoring", page: <MonitoringPage /> },
  ]],
  ["Application control", [
    { path: "screens", label: "Screen Manager", Icon: SystemIcon, area: "screens", page: <ScreensPage /> },
    { path: "config", label: "App Configuration", Icon: EditIcon, area: "config", page: <ConfigPage /> },
    { path: "releases", label: "Releases & Versions", Icon: TagIcon, area: "releases", page: <ReleasesPage /> },
  ]],
  ["Security & integrations", [
    { path: "audit", label: "Audit Logs", Icon: AuditIcon, area: "audit", page: <AuditPage /> },
    { path: "incidents", label: "Alerts & Incidents", Icon: WarnIcon, area: "incidents", page: <IncidentsPage /> },
    { path: "integrations", label: "Integrations & APIs", Icon: GridIcon, area: "integrations", page: <IntegrationsPage /> },
  ]],
];

function allowed(item: Item, me: PortalMe): boolean {
  return item.area === null || item.area in me.permissions;
}

export default function SuperPortal() {
  const { user, loading, logout } = useAuth();
  if (loading) return <SplashScreen />;
  if (!user) return <Navigate to="/super/login" replace />;
  if (!user.can_open_portal) return <Navigate to={isOperator(user) ? "/ops" : "/"} replace />;
  if (user.must_change_password) {
    return (
      <div className="admin ops-solo">
        <ForcePasswordChange />
      </div>
    );
  }
  return <Gate onExpired={logout} />;
}

function Gate({ onExpired }: { onExpired: () => void }) {
  const me = usePortal();
  const expired = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (expired) onExpired();
  }, [expired, onExpired]);

  if (me.data && !me.data.mfa_verified) return <MfaSetup />;
  if (me.data) return <Shell me={me.data} />;
  if (me.isError && !expired) {
    return (
      <div className="admin ops-solo">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </div>
    );
  }
  return <SplashScreen />;
}

function Shell({ me }: { me: PortalMe }) {
  const { user, logout } = useAuth();
  const [nav, setNav] = useState(false);
  const [account, setAccount] = useState(false);
  const location = useLocation();
  useEffect(() => {
    setNav(false);
    setAccount(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const items = GROUPS.flatMap(([, list]) => list).filter((i) => allowed(i, me));
  const name = user?.full_name ?? "";
  const live = me.environment === "production";

  return (
    <div
      className={nav ? "admin sp sp-nav-open" : "admin sp"}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setNav(false);
          setAccount(false);
        }
      }}
    >
      <a className="sp-skip" href="#sp-main">
        Skip to content
      </a>
      <aside className="sp-side" id="sp-side">
        <p className="sp-brand">
          <BoltIcon /> ChargeHub
        </p>
        <p className="sp-brand-sub">Super Admin</p>
        <p className={live ? "sp-env sp-env-live" : "sp-env"}>
          {live ? "Production control" : `${me.environment} environment`}
        </p>
        <nav aria-label="Portal">
          {GROUPS.map(([title, list]) => {
            const shown = list.filter((i) => allowed(i, me));
            if (!shown.length) return null;
            return (
              <div key={title}>
                <p className="sp-nav-title">{title}</p>
                {shown.map(({ path, label, Icon }) => (
                  <NavLink
                    key={path}
                    to={path ? `/super/${path}` : "/super"}
                    end={!path}
                    className={({ isActive }) => (isActive ? "sp-link sp-link-on" : "sp-link")}
                  >
                    <Icon />
                    <span className="grow">{label}</span>
                    {path === "approvals" && me.approvals_waiting > 0 && (
                      <span className="sp-count">{me.approvals_waiting}</span>
                    )}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <p className="sp-side-foot">Secure workspace • v{me.version}</p>
      </aside>
      <button
        type="button"
        className="sp-scrim"
        aria-label="Close menu"
        tabIndex={nav ? 0 : -1}
        onClick={() => setNav(false)}
      />

      <div className="sp-body">
        <header className="sp-top">
          <button
            type="button"
            className="iconbtn sp-burger"
            aria-label={nav ? "Close menu" : "Open menu"}
            aria-expanded={nav}
            aria-controls="sp-side"
            onClick={() => setNav((v) => !v)}
          >
            {nav ? <CloseIcon /> : <MenuIcon />}
          </button>
          <GlobalSearch />
          <span className="grow" />
          <ThemeToggleButton />
          {"incidents" in me.permissions && (
            <Link
              to="/super/incidents"
              className="ops-round"
              aria-label={`Open incidents: ${me.incidents_open}`}
            >
              <BellIcon />
              {me.incidents_open > 0 && (
                <span className="ops-badge ops-badge-bad">{me.incidents_open}</span>
              )}
            </Link>
          )}
          <div className="sp-account">
            <button
              type="button"
              className="sp-avatar"
              aria-label="Account"
              aria-expanded={account}
              onClick={() => setAccount((v) => !v)}
            >
              {initials(name)}
            </button>
            {account && (
              <div className="card sp-account-menu">
                <strong>{name}</strong>
                <span className="muted small">{me.role_name}</span>
                {isOperator(user) && <Link to="/ops">Admin console</Link>}
                {isOperator(user) && <Link to="/ops/settings">Profile & password</Link>}
                <button type="button" className="linkbtn" onClick={logout}>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="sp-main" id="sp-main" tabIndex={-1}>
          <Routes>
            {items.map((i) =>
              i.path ? (
                <Route key={i.path} path={i.path} element={i.page} />
              ) : (
                <Route key="index" index element={i.page} />
              ),
            )}
            {/* Unknown, or not theirs: their first screen. */}
            <Route
              path="*"
              element={<Navigate to={items[0].path ? `/super/${items[0].path}` : "/super"} replace />}
            />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const open = term.length >= 2 && q.trim().length >= 2;
  const hits = useQuery({
    queryKey: ["portal", "search", term],
    queryFn: () => portal.search(term),
    enabled: open,
  });

  function go(link: string) {
    setQ("");
    setTerm("");
    navigate(link);
  }

  return (
    <form
      className="sp-global"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (hits.data?.[0]) go(hits.data[0].link);
      }}
      onKeyDown={(e) => e.key === "Escape" && setQ("")}
    >
      <label className="sp-search">
        <SearchIcon />
        <span className="sr-only">Search the platform</span>
        <input
          type="search"
          value={q}
          placeholder="Search hubs, devices, people…"
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {open && (
        <div className="card sp-hits">
          {hits.isError ? (
            <p>Search is not answering.</p>
          ) : !hits.data ? (
            <p>Searching…</p>
          ) : !hits.data.length ? (
            <p>Nothing matches “{term}”.</p>
          ) : (
            hits.data.map((h) => (
              <button key={h.link + h.title} type="button" onClick={() => go(h.link)}>
                <span className="grow">
                  <strong>{h.title}</strong>
                  <span className="muted small block">{h.subtitle}</span>
                </span>
                <span className="faint small">{h.kind}</span>
              </button>
            ))
          )}
        </div>
      )}
    </form>
  );
}
