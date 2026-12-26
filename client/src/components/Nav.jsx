import { useState } from 'react';
import { NavLink } from 'react-router';
import {
  Ban,
  CalendarCheck,
  Kanban,
  LogOut,
  MoreHorizontal,
  Settings,
  Shield,
  Sparkles,
  SunMedium,
  Users,
  Wallet,
} from 'lucide-react';
import { Drawer } from './ui/primitives.jsx';
import { cn } from '../lib/utils.js';
import { useLogout } from '../hooks/useAuth.js';

const PRIMARY_LINKS = [
  { to: '/today', label: 'Today', icon: SunMedium },
  { to: '/tasks', label: 'Tasks', icon: CalendarCheck },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/vision', label: 'Vision', icon: Sparkles },
];

const SECONDARY_LINKS = [
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/icks', label: 'Ick List', icon: Ban },
  { to: '/circle', label: 'Circle', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function SidebarItem({ to, label, icon: Icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
          isActive
            ? 'bg-[#F2A61D] text-[#14213D]'
            : 'text-[var(--text)] hover:bg-[var(--surface-muted)]',
        )
      }
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  );
}

export function Nav({ user }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const logout = useLogout();

  const secondary =
    user?.role === 'admin'
      ? [...SECONDARY_LINKS, { to: '/admin', label: 'Admin', icon: Shield }]
      : SECONDARY_LINKS;

  function handleLogout() {
    setMoreOpen(false);
    logout.mutate();
  }

  return (
    <>
      {/* Desktop sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border)] lg:bg-[var(--surface)] lg:pr-4 lg:pt-[max(1rem,env(safe-area-inset-top))] lg:pb-[max(1rem,env(safe-area-inset-bottom))] lg:pl-[max(1rem,env(safe-area-inset-left))] lg:sticky lg:top-0 lg:h-screen">
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14213D] text-[#F2A61D] font-display font-bold text-sm">
            27
          </div>
          <div>
            <p className="font-display text-base font-bold leading-tight text-[var(--text)]">
              Life-OS
            </p>
            <p className="text-xs text-[var(--text-muted)]">2027 planner</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1">
          {PRIMARY_LINKS.map((item) => (
            <SidebarItem key={item.to} {...item} />
          ))}
          <div className="my-3 border-t border-[var(--border)]" />
          {secondary.map((item) => (
            <SidebarItem key={item.to} {...item} />
          ))}
        </nav>

        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-semibold text-[var(--text)]">{user?.name}</p>
            <p className="truncate text-xs text-[var(--text-muted)]">@{user?.username}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Mobile / tablet bottom tab bar (< 1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border)] bg-[var(--surface)] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {PRIMARY_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 min-w-[60px] flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-[var(--text)]' : 'text-[var(--text-muted)]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-8 w-12 items-center justify-center rounded-full',
                      isActive && 'bg-[#F2A61D] text-[#14213D]',
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex min-h-14 min-w-[60px] flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-[var(--text-muted)] cursor-pointer"
          aria-label="More navigation"
        >
          <span className="flex h-8 w-12 items-center justify-center rounded-full">
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>More</span>
        </button>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen} title="More">
        <div className="flex flex-col gap-1.5 pb-[env(safe-area-inset-bottom)]">
          {secondary.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-medium',
                    isActive
                      ? 'bg-[#F2A61D] text-[#14213D]'
                      : 'bg-[var(--surface-muted)] text-[var(--text)]',
                  )
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex min-h-12 w-full items-center gap-3 rounded-xl border border-[var(--border)] px-4 text-base font-medium text-[var(--rose-text)] cursor-pointer"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </Drawer>
    </>
  );
}
