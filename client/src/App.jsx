import { PwaUpdatePrompt } from './components/PwaUpdatePrompt.jsx';
import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { normalizeViewPreferences } from '@life-os/shared';
import { useMe } from './hooks/useAuth.js';
import { UI_VARIANT_EVENT, applyThemeMode, applyUiVariant, getUiVariant } from './lib/utils.js';
import { applyViewPrefs, getLocalViewPrefs, saveLocalViewPrefs } from './lib/viewPrefs.js';
import { AppShell } from './components/AppShell.jsx';
import { ListPageSkeleton } from './components/states/States.jsx';

function lazyPage(importer) {
  return lazy(() =>
    importer().then((mod) => {
      if (!mod || !mod.default) {
        const key = 'life-os:preload-reloaded';
        if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          window.location.reload();
        }
        throw new Error('Failed to load page module');
      }
      return mod;
    }),
  );
}

const Welcome = lazyPage(() => import('./pages/Welcome.jsx'));
const Auth = lazyPage(() => import('./pages/Auth.jsx'));
const Today = lazyPage(() => import('./pages/Today.jsx'));
const Tasks = lazyPage(() => import('./pages/Tasks.jsx'));
const Board = lazyPage(() => import('./pages/Board.jsx'));
const VisionBoard = lazyPage(() => import('./pages/VisionBoard.jsx'));
const Diary = lazyPage(() => import('./pages/Diary.jsx'));
const IckList = lazyPage(() => import('./pages/IckList.jsx'));
const Money = lazyPage(() => import('./pages/Money.jsx'));
const Circle = lazyPage(() => import('./pages/Circle.jsx'));
const Settings = lazyPage(() => import('./pages/Settings.jsx'));
const Admin = lazyPage(() => import('./pages/Admin.jsx'));
const MorningBrief = lazyPage(() => import('./pages/MorningBrief.jsx'));
const EveningWrapUp = lazyPage(() => import('./pages/EveningWrapUp.jsx'));
const WeeklyRecap = lazyPage(() => import('./pages/WeeklyRecap.jsx'));
const YearTracker = lazyPage(() => import('./pages/YearTracker.jsx'));
const Wardrobe = lazyPage(() => import('./pages/Wardrobe.jsx'));
const AiStudio = lazyPage(() => import('./pages/AiStudio.jsx'));
const Workspace = lazyPage(() => import('./pages/Workspace.jsx'));
const Planner2027 = lazyPage(() => import('./pages/Planner2027.jsx'));

function Protected({ user, loading, children }) {
  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <ListPageSkeleton />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function AdminOnly({ user, loading, children }) {
  if (loading) return <ListPageSkeleton />;
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role !== 'admin') return <Navigate to="/today" replace />;
  return children;
}

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <ListPageSkeleton />
    </div>
  );
}

export default function App() {
  const { data: user, isLoading } = useMe();

  useEffect(() => {
    const mode = user?.theme_mode || localStorage.getItem('life-os-theme') || 'system';
    applyThemeMode(mode);
    if (user?.theme_mode) {
      localStorage.setItem('life-os-theme', user.theme_mode);
    }

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq || mode !== 'system') return undefined;
    const handler = () => applyThemeMode('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [user?.theme_mode]);

  useEffect(() => {
    applyUiVariant(getUiVariant());
    const onVariantChange = () => applyUiVariant(getUiVariant());
    window.addEventListener(UI_VARIANT_EVENT, onVariantChange);
    return () => window.removeEventListener(UI_VARIANT_EVENT, onVariantChange);
  }, []);

  useEffect(() => {
    applyViewPrefs(getLocalViewPrefs());
  }, []);

  useEffect(() => {
    if (user?.preferences) {
      const resolved = normalizeViewPreferences(user.preferences);
      applyViewPrefs(resolved);
      saveLocalViewPrefs(resolved);
    } else if (!isLoading && user === null) {
      applyViewPrefs(getLocalViewPrefs());
    }
  }, [user, isLoading]);

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Welcome user={user} />} />
        <Route path="/auth" element={<Auth user={user} mode="login" />} />
        <Route path="/login" element={<Auth user={user} mode="login" />} />
        <Route path="/join" element={<Auth user={user} mode="join" />} />

        <Route
          element={
            <Protected user={user} loading={isLoading}>
              <AppShell user={user} />
            </Protected>
          }
        >
          <Route path="/today" element={<Today user={user} />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/board" element={<Board />} />
          <Route path="/vision" element={<VisionBoard />} />
          <Route path="/diary" element={<Diary user={user} />} />
          <Route path="/icks" element={<IckList />} />
          <Route path="/money" element={<Money />} />
          <Route path="/circle" element={<Circle user={user} />} />
          <Route path="/morning-brief" element={<MorningBrief />} />
          <Route path="/wrapup" element={<EveningWrapUp />} />
          <Route path="/recap" element={<WeeklyRecap />} />
          <Route path="/tracker" element={<YearTracker />} />
          <Route path="/wardrobe" element={<Wardrobe user={user} />} />
          <Route path="/ai" element={<AiStudio />} />
          <Route path="/planner" element={<Planner2027 />} />
          <Route path="/workspace" element={<Workspace />} />
          <Route path="/settings" element={<Settings user={user} />} />
          <Route
            path={user?.admin_portal_path || '/moderator'}
            element={
              <AdminOnly user={user} loading={isLoading}>
                <Admin user={user} />
              </AdminOnly>
            }
          />
          {user?.admin_portal_path && user.admin_portal_path !== '/moderator' && (
            <Route
              path="/moderator"
              element={
                <AdminOnly user={user} loading={isLoading}>
                  <Admin user={user} />
                </AdminOnly>
              }
            />
          )}
          <Route path="/admin" element={<Navigate to="/today" replace />} />
        </Route>

        <Route path="*" element={<Navigate to={user ? '/today' : '/'} replace />} />
      </Routes>
      <PwaUpdatePrompt />
    </Suspense>
  );
}
export { PwaUpdatePrompt };
