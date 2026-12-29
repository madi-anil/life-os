import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import {
  Ban,
  BarChart3,
  BookOpen,
  CalendarCheck,
  Cloud,
  Grid3X3,
  Kanban,
  Lock,
  LogOut,
  MessageSquarePlus,
  MoonStar,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Shirt,
  Sparkles,
  Sun,
  SunMedium,
  Users,
  Wallet,
} from 'lucide-react';
import { isFeatureEnabled } from '@life-os/shared';
import { Drawer } from './ui/primitives.jsx';
import { getNavCollapsed, setNavCollapsed } from '../lib/navPrefs.js';
import { cn } from '../lib/utils.js';
import { useLogout } from '../hooks/useAuth.js';

const PRIMARY_LINKS = [
  { to: '/today', label: 'Today', icon: SunMedium },
  { to: '/tasks', label: 'Tasks', icon: CalendarCheck },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/vision', label: 'Vision', icon: Sparkles },
];

const BASE_SECONDARY_LINKS = [
  { to: '/morning-brief', label: 'Morning Brief', icon: Sun },
  { to: '/wrapup', label: 'Wrap-Up', icon: MoonStar },
  { to: '/recap', label: 'Weekly Recap', icon: BarChart3 },
  { to: '/tracker', label: '2027 Tracker', icon: Grid3X3 },
  { to: '/wardrobe', label: 'Wardrobe', icon: Shirt },
  { to: '/ai', label: 'AI Studio', icon: Sparkles },
  { to: '/workspace', label: 'Workspace', icon: Cloud },
  { to: '/diary', label: 'Diary', icon: BookOpen },
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/icks', label: 'Ick List', icon: Ban },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function SidebarItem({ to, label, icon: Icon, collapsed = false }) {
  return (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center rounded-lg py-2 text-sm font-medium transition-colors duration-150',
          collapsed ? 'justify-center px-2' : 'gap-3 px-3',
          isActive
            ? 'bg-[#F2A61D] text-[var(--text)]'
            : 'text-[var(--text)] hover:bg-[var(--surface-muted)]',
        )
      }
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  );
}

export function Nav({ user }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => getNavCollapsed());
  const location = useLocation();
  const logout = useLogout();

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  function handleToggleCollapsed() {
    setCollapsed((prev) => setNavCollapsed(!prev));
  }

  const userOverrides = user?.features ?? user?.feature_flags;
  const groupCircleEnabled = isFeatureEnabled('groupCircle', { userOverrides });
  const feedbackEnabled = isFeatureEnabled('feedback', { userOverrides });
  const circleLink = {
    to: '/circle',
    label: groupCircleEnabled ? 'Circle' : 'Sync Vault',
    icon: groupCircleEnabled ? Users : Lock,
  };
  const secondaryBase = [
    ...BASE_SECONDARY_LINKS.slice(0, -1),
    circleLink,
    BASE_SECONDARY_LINKS[BASE_SECONDARY_LINKS.length - 1],
  ];
  const moderatorPath = user?.admin_portal_path || '/moderator';
  const secondary =
    user?.role === 'admin'
      ? [...secondaryBase, { to: moderatorPath, label: 'Moderator', icon: Shield }]
      : secondaryBase;

  function handleLogout() {
    setMoreOpen(false);
    logout.mutate();
  }

  return (
    <>
      {/* Desktop sidebar (>= 1024px) */}
      <aside
        data-tour-step="main-nav"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'hidden lg:flex lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border)] lg:bg-[var(--surface)] lg:pt-[max(1rem,env(safe-area-inset-top))] lg:pb-[max(1rem,env(safe-area-inset-bottom))] lg:sticky lg:top-0 lg:h-screen transition-[width] duration-150',
          collapsed
            ? 'lg:w-20 lg:px-2.5 lg:pl-[max(0.625rem,env(safe-area-inset-left))]'
            : 'lg:w-60 lg:pr-4 lg:pl-[max(1rem,env(safe-area-inset-left))]',
        )}
      >
        <div
          className={cn(
            'mb-6 flex items-center pt-1',
            collapsed ? 'flex-col gap-2' : 'justify-between gap-2 px-1',
          )}
        >
          <div className={cn('flex items-center gap-2.5', collapsed && 'justify-center')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--text)] font-display font-bold text-sm">
              27
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-display text-base font-bold leading-tight text-[var(--text)]">
                  Life-OS
                </p>
                <p className="text-xs text-[var(--text-muted)]">2027 planner</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleCollapsed}
            aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand menu' : 'Collapse menu'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1">
          {PRIMARY_LINKS.map((item) => (
            <SidebarItem key={item.to} {...item} collapsed={collapsed} />
          ))}
          <div className="my-3 border-t border-[var(--border)]" />
          {secondary.map((item) => (
            <SidebarItem key={item.to} {...item} collapsed={collapsed} />
          ))}
        </nav>

        <div className="mt-4 border-t border-[var(--border)] pt-3">
          {!collapsed && (
            <div className="mb-2 px-2">
              <p className="truncate text-sm font-semibold text-[var(--text)]">{user?.name}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">@{user?.username}</p>
            </div>
          )}
          {feedbackEnabled && (
            <NavLink
              to="/settings#feedback"
              title={collapsed ? 'Feedback' : undefined}
              aria-label={collapsed ? 'Feedback' : undefined}
              className={cn(
                'mb-1 flex min-h-11 w-full items-center rounded-lg text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
                collapsed ? 'justify-center px-2' : 'gap-3 px-3',
              )}
            >
              <MessageSquarePlus className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>Feedback</span>}
            </NavLink>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? 'Log out' : undefined}
            aria-label={collapsed ? 'Log out' : undefined}
            className={cn(
              'flex min-h-11 w-full items-center rounded-lg text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer',
              collapsed ? 'justify-center px-2' : 'gap-3 px-3',
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Log out</span>}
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
                      isActive && 'bg-[#F2A61D] text-[var(--text)]',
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
                      ? 'bg-[#F2A61D] text-[var(--text)]'
                      : 'bg-[var(--surface-muted)] text-[var(--text)]',
                  )
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          {feedbackEnabled && (
            <NavLink
              to="/settings#feedback"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-12 items-center gap-3 rounded-xl bg-[var(--surface-muted)] px-4 text-base font-medium text-[var(--text)]"
            >
              <MessageSquarePlus className="h-5 w-5" aria-hidden="true" />
              <span>Feedback</span>
            </NavLink>
          )}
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
