import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { api, type WhoAmIOut } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { roleLabel } from "@/auth/home";
import {
  AuditIcon,
  BellIcon,
  ChevronRightIcon,
  CounterIcon,
  GaugeIcon,
  LogoutIcon,
  ReportsIcon,
  SearchIcon,
  SessionsIcon,
  SettingsIcon,
  StationsIcon,
  TagIcon,
  UserIcon,
  LockIcon,
  WalletIcon,
} from "@/components/icons";
import { ScreenBanner } from "@/components/ScreenContent";
import { ThemeToggleButton } from "@/components/ThemeToggle";
import ForcePasswordChange from "@/ops/ForcePasswordChange";
import { relativeTime } from "@/ops/PowerBadge";
import { EmptyState, initials, Sheet, useWhoami } from "@/ops/ui";

type Icon = ComponentType<{ className?: string }>;

interface NavItem {
  to: string;
  label: string;
  Icon: Icon;
  end?: boolean;
  show?: (p: WhoAmIOut) => boolean;
}

const DASHBOARD: NavItem = { to: "/ops", label: "Dashboard", Icon: GaugeIcon, end: true };
const STATIONS: NavItem = { to: "/ops/stations", label: "Stations", Icon: StationsIcon };
const SESSIONS: NavItem = { to: "/ops/sessions", label: "Sessions", Icon: SessionsIcon };
const WALLET: NavItem = {
  to: "/ops/wallet",
  label: "Wallet",
  Icon: WalletIcon,
  show: (p) => p.can_view_wallet,
};
const REPORTS: NavItem = { to: "/ops/reports", label: "Reports", Icon: ReportsIcon };
const COUNTER: NavItem = { to: "/ops/counter", label: "Counter", Icon: CounterIcon };

/** Everything else, reached from the menu on a phone and the sidebar on desktop. */
const MORE: NavItem[] = [
  COUNTER,
  { to: "/ops/lookup", label: "Find a PIN", Icon: SearchIcon },
  { to: "/ops/customers", label: "Customers", Icon: UserIcon },
  {
    to: "/ops/plans",
    label: "Plans & pricing",
    Icon: TagIcon,
    show: (p) => p.can_manage_stations,
  },
  { to: "/ops/audit", label: "Audit trail", Icon: AuditIcon },
  { to: "/ops/settings", label: "Settings", Icon: SettingsIcon },
];

function visible(items: NavItem[], p: WhoAmIOut | undefined): NavItem[] {
  return items.filter((i) => !i.show || (p ? i.show(p) : false));
}

/**
 * The admin console shell.
 *
 * On a phone it is the Figma: brand bar on top, five tabs at the bottom
 * (Dashboard, Stations, Sessions, Wallet, Reports). Staff who cannot see the
 * wallet get Counter in that slot instead, since the counter is their job.
 * Everything else lives behind the avatar menu. On a wide screen the same
 * destinations become a sidebar.
 *
 * Wrapped in `.admin`, which swaps the customer palette for the admin
 * design's navy one — the two products share components, not a colour.
 */
export default function OpsShell() {
  const { user, logout } = useAuth();
  const { data: perms } = useWhoami();
  const [menu, setMenu] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const location = useLocation();

  const alerts = useQuery({
    queryKey: ["ops", "alerts"],
    queryFn: api.opsAlerts,
    refetchInterval: 30_000,
    enabled: Boolean(user && !user.must_change_password),
  });
  const urgent = (alerts.data ?? []).filter((a) => a.severity !== "info").length;
  const total = alerts.data?.length ?? 0;

  // Close any open sheet when the route changes underneath it.
  useEffect(() => {
    setMenu(false);
    setAlertsOpen(false);
  }, [location.pathname]);

  if (user?.must_change_password) {
    return (
      <div className="admin ops-solo">
        <ForcePasswordChange />
      </div>
    );
  }

  const tabs = visible([DASHBOARD, STATIONS, SESSIONS, WALLET, REPORTS], perms);
  if (perms && !perms.can_view_wallet) tabs.splice(3, 0, COUNTER);
  const more = visible(MORE, perms);
  if (user?.can_open_portal) more.push({ to: "/super", label: "Super Admin portal", Icon: LockIcon });
  const name = user?.full_name ?? "";

  return (
    <div className="admin ops">
      <aside className="ops-side" aria-label="Console navigation">
        <div className="ops-brand">
          <span className="ops-wordmark">ChargeHub</span>
          <span className="ops-brand-sub">Admin</span>
        </div>
        <nav className="ops-nav">
          {visible([DASHBOARD, STATIONS, SESSIONS, WALLET, REPORTS], perms).map((item) => (
            <SideLink key={item.to} item={item} />
          ))}
          <span className="ops-nav-rule" role="separator" />
          {more.map((item) => (
            <SideLink key={item.to} item={item} />
          ))}
        </nav>
        <div className="ops-side-foot">
          <div className="ops-who">
            <span className="avatar avatar-sm" aria-hidden="true">
              {initials(name)}
            </span>
            <span className="grow">
              <span className="ops-who-name">{name}</span>
              <span className="ops-who-role">
                {roleLabel(user?.role ?? "")}
                {perms && !perms.all_stations && ` · ${perms.stations.length} hubs`}
              </span>
            </span>
          </div>
          <div className="row ops-side-actions">
            <ThemeToggleButton />
            <button type="button" className="btn btn-ghost btn-sm grow" onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="ops-body">
        <header className="ops-topbar">
          <span className="ops-wordmark ops-topbar-brand">ChargeHub</span>
          <span className="grow" />
          <button
            type="button"
            className="ops-round"
            onClick={() => setAlertsOpen(true)}
            aria-label={total ? `Alerts, ${total}` : "Alerts"}
            aria-haspopup="dialog"
          >
            <BellIcon />
            {total > 0 && (
              <span className={urgent ? "ops-badge ops-badge-bad" : "ops-badge"}>
                {total > 9 ? "9+" : total}
              </span>
            )}
          </button>
          <button
            type="button"
            className="ops-round ops-avatar-btn"
            onClick={() => setMenu(true)}
            aria-label="Account and more"
            aria-haspopup="dialog"
          >
            {initials(name).slice(0, 1)}
          </button>
        </header>

        <main className="ops-main">
          <ScreenBanner />
          <Outlet />
        </main>
      </div>

      <nav
        className="ops-tabbar"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
        aria-label="Main"
      >
        {tabs.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => (isActive ? "tab tab-on" : "tab")}
          >
            {({ isActive }) => (
              <>
                <Icon />
                <span>{label}</span>
                {isActive && <span className="sr-only"> (current)</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {menu && (
        <Sheet title={name || "Account"} subtitle={user?.email} onClose={() => setMenu(false)}>
          <p className="ops-menu-role">
            <span className="spill spill-info">{roleLabel(user?.role ?? "")}</span>
            <span className="muted small">
              {perms?.all_stations
                ? "All stations"
                : perms?.stations.map((s) => s.name).join(", ")}
            </span>
          </p>
          <ul className="ops-menu">
            {more.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink to={to} className="ops-menu-item">
                  <Icon className="ops-menu-icon" />
                  <span className="grow">{label}</span>
                  <ChevronRightIcon className="ops-menu-chev" />
                </NavLink>
              </li>
            ))}
            <li>
              <button type="button" className="ops-menu-item ops-menu-danger" onClick={logout}>
                <LogoutIcon className="ops-menu-icon" />
                <span className="grow">Sign out</span>
              </button>
            </li>
          </ul>
        </Sheet>
      )}

      {alertsOpen && (
        <AlertsSheet
          alerts={alerts.data ?? []}
          loading={alerts.isLoading}
          onClose={() => setAlertsOpen(false)}
        />
      )}
    </div>
  );
}

function SideLink({ item }: { item: NavItem }) {
  const { to, label, Icon, end } = item;
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => (isActive ? "ops-link ops-link-on" : "ops-link")}
    >
      <Icon />
      <span>{label}</span>
    </NavLink>
  );
}

function AlertsSheet({
  alerts,
  loading,
  onClose,
}: {
  alerts: Awaited<ReturnType<typeof api.opsAlerts>>;
  loading: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  return (
    <Sheet
      title="Alerts"
      subtitle="Worked out from live station state, so they clear themselves once fixed."
      onClose={onClose}
    >
      {loading ? (
        <p className="muted">Loading…</p>
      ) : alerts.length === 0 ? (
        <EmptyState title="All clear">No faults, outages or approvals waiting.</EmptyState>
      ) : (
        <ul className="ops-alerts">
          {alerts.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className={`ops-alert-row ops-alert-${a.severity}`}
                onClick={() => {
                  if (a.link) navigate(a.link);
                  onClose();
                }}
              >
                <span className="ops-alert-dot" aria-hidden="true" />
                <span className="grow">
                  <span className="ops-alert-title">{a.title}</span>
                  <span className="muted small block">{a.detail}</span>
                </span>
                {a.at && <span className="faint small nowrap">{relativeTime(a.at)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
