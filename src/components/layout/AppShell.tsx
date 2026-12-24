// Top navigation shared by every page, with the data-mode badge.
import { NavLink, Outlet } from 'react-router-dom';
import { Anchor, Database, Eye, LayoutDashboard, LogOut, Moon, Route, Settings2, Ship, Sun } from 'lucide-react';
import { accessRequired, lock } from '@/lib/access';
import { useTheme } from '@/lib/theme';
import { useLandscape } from '@/store/landscape';
import { useViewer, useViewerStore } from '@/store/viewer';
import { dataMode, standalone, supabaseConfigured } from '@/lib/datasource';
import { cx } from '@/components/ui';

const WORLD = { to: '/world', label: 'Port World', icon: Ship };

const NAV = [
  { to: '/', label: 'Port Nexus Overview', icon: LayoutDashboard, end: true },
  { to: '/systems', label: 'Systems', icon: Database },
  { to: '/journeys', label: 'Journeys', icon: Route },
  { to: '/admin', label: 'Admin', icon: Settings2, adminOnly: true },
];

export function AppShell() {
  const platform = useLandscape((s) => s.platform);
  const viewer = useViewer();
  return (
    <div className="flex h-full flex-col">
      <header className="z-20 flex shrink-0 items-center gap-4 border-b border-navy-900 bg-navy-900 px-4 py-2 text-white">
        <NavLink to="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-gradient-to-br from-harbor-500 to-nexus-400">
            <Anchor className="h-4 w-4 text-navy-950" aria-hidden />
          </span>
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold tracking-[0.14em]">{platform.name}</span>
            <span className="hidden text-[11px] text-harbor-300 sm:block">{platform.tagline}</span>
          </span>
        </NavLink>
        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label="Main">
          {NAV.filter((n) => !n.adminOnly || viewer.isAdmin).map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors',
                  isActive ? 'bg-white/10 text-white shadow-[inset_0_-2px_0_#22c3e6]' : 'text-harbor-300 hover:bg-white/5 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">{label}</span>
            </NavLink>
          ))}
        </nav>
        {!standalone && <ViewAs />}
        {!standalone && <DataModeBadge />}
        <ThemeToggle />
        {/* Port World sits on the right, beside Sign out */}
        <NavLink
          to={WORLD.to}
          className={({ isActive }) =>
            cx(
              'flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors',
              isActive ? 'border-nexus-400/60 bg-white/10 text-white shadow-[inset_0_-2px_0_#22c3e6]' : 'border-white/15 text-harbor-300 hover:bg-white/10 hover:text-white',
            )
          }
        >
          <WORLD.icon className="h-4 w-4" aria-hidden />
          <span className="hidden md:inline">{WORLD.label}</span>
        </NavLink>
        {accessRequired && (
          <button
            type="button"
            id="sign-out"
            onClick={lock}
            title="Sign out"
            aria-label="Sign out"
            className="grid shrink-0 place-items-center rounded-md border border-white/15 p-1.5 text-harbor-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        )}
      </header>
      <main className="relative min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Preview of what each user sees. Demo Mode has no per-person sign-in, so this is a preview,
 * not access control. Shown once users are added in Admin › User management.
 */
function ViewAs() {
  const users = useLandscape((s) => s.users);
  const viewAsId = useViewerStore((s) => s.viewAsId);
  const setViewAs = useViewerStore((s) => s.setViewAs);
  if (!users.length) return null;
  const current = users.some((u) => u.id === viewAsId) ? viewAsId! : '';
  return (
    <label
      className={cx(
        'flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold',
        current ? 'border-amber-300/60 bg-amber-300/15 text-amber-100' : 'border-white/15 text-harbor-300',
      )}
      title="Preview what a user sees. Demo Mode has no per-person sign-in, so this is not access control."
    >
      <Eye className="h-4 w-4" aria-hidden />
      <span className="hidden xl:inline">View as</span>
      <select
        id="view-as"
        aria-label="View as"
        value={current}
        onChange={(e) => setViewAs(e.target.value || null)}
        className="max-w-[9rem] cursor-pointer bg-transparent text-xs font-semibold outline-none [&>option]:text-ink-900"
      >
        <option value="">Admin (all)</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} · {u.role}
          </option>
        ))}
      </select>
    </label>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      id="theme-toggle"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="flex shrink-0 items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-harbor-300 transition-colors hover:bg-white/10 hover:text-white"
    >
      {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      <span className="hidden lg:inline">{dark ? 'Light mode' : 'Dark mode'}</span>
    </button>
  );
}

export function DataModeBadge() {
  const demo = dataMode === 'demo';
  return (
    <span
      className={cx(
        'hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex',
        demo ? 'border-amber-300/50 bg-amber-300/15 text-amber-200' : 'border-emerald-300/50 bg-emerald-300/15 text-emerald-200',
      )}
      title={
        demo
          ? `Demo Mode: seed data and changes are stored in this browser only, not shared with other users.${supabaseConfigured ? ' Supabase credentials were found; the shared database adapter arrives in Phase 4.' : ''}`
          : 'Connected to the shared Supabase database.'
      }
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', demo ? 'bg-amber-300' : 'bg-emerald-300')} />
      {demo ? 'Demo Mode · this browser only' : 'Shared database'}
    </span>
  );
}
