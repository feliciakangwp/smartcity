import { lazy, Suspense, useEffect } from 'react';
import { createBrowserRouter, createHashRouter, Navigate, RouterProvider, useLocation, useRouteError } from 'react-router-dom';
import { AppErrorBoundary } from '@/components/layout/AppErrorBoundary';
import { standalone } from '@/lib/datasource';
import { AppShell } from '@/components/layout/AppShell';
import { Toaster } from '@/components/ui/Toast';
import { useLandscape } from '@/store/landscape';
import { useWorld } from '@/store/world';

const WorldPage = lazy(() => import('@/pages/WorldPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const SystemsPage = lazy(() => import('@/pages/SystemsPage'));
const JourneysPage = lazy(() => import('@/pages/JourneysPage'));
const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'));
const AdminHome = lazy(() => import('@/pages/admin/AdminHome'));
const AdminZones = lazy(() => import('@/pages/admin/AdminZones'));
const AdminSystems = lazy(() => import('@/pages/admin/AdminSystems'));
const AdminSettings = lazy(() => import('@/pages/admin/AdminSettings'));
const AdminUsers = lazy(() => import('@/pages/admin/AdminUsers'));
const AdminIntegrations = lazy(() => import('@/pages/admin/AdminReadOnly').then((m) => ({ default: m.AdminIntegrations })));
const AdminJourneys = lazy(() => import('@/pages/admin/AdminReadOnly').then((m) => ({ default: m.AdminJourneys })));
const AdminMaritime = lazy(() => import('@/pages/admin/AdminReadOnly').then((m) => ({ default: m.AdminMaritime })));

function Loading() {
  return <div className="grid h-full place-items-center text-sm font-semibold text-ink-500">Loading Port Nexus…</div>;
}

const page = (el: JSX.Element) => <Suspense fallback={<Loading />}>{el}</Suspense>;

/** Port Nexus Overview is the landing page. Older Port World deep links (/?focus=…) still open the world. */
function Home() {
  const { search } = useLocation();
  if (new URLSearchParams(search).has('focus')) return <Navigate to={`/world${search}`} replace />;
  return page(<DashboardPage />);
}

/** Hands page errors to the app's error boundary (reload after a deploy, or a clear message). */
function RouteError(): JSX.Element {
  throw useRouteError();
}

// The share build opens from a file, so it keeps the page address in the # part.
const createRouter = standalone ? createHashRouter : createBrowserRouter;

const router = createRouter([
  {
    element: <AppShell />,
    errorElement: <AppErrorBoundary><RouteError /></AppErrorBoundary>,
    children: [
      { path: '/', element: <Home /> },
      { path: '/world', element: page(<WorldPage />) },
      { path: '/dashboard', element: <Navigate to="/" replace /> },
      { path: '/systems', element: page(<SystemsPage />) },
      { path: '/journeys', element: page(<JourneysPage />) },
      {
        path: '/admin',
        element: page(<AdminLayout />),
        children: [
          { index: true, element: page(<AdminHome />) },
          { path: 'zones', element: page(<AdminZones />) },
          { path: 'systems', element: page(<AdminSystems />) },
          { path: 'integrations', element: page(<AdminIntegrations />) },
          { path: 'journeys', element: page(<AdminJourneys />) },
          { path: 'maritime', element: page(<AdminMaritime />) },
          { path: 'users', element: page(<AdminUsers />) },
          { path: 'settings', element: page(<AdminSettings />) },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
], standalone ? undefined : { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });

export default function App() {
  useEffect(() => {
    // Apply stored simulation defaults once on start.
    const { ambientEnabled, defaultSpeed } = useLandscape.getState().simulation;
    useWorld.setState({ showAmbient: ambientEnabled, speed: ([0, 1, 2, 4].includes(defaultSpeed) ? defaultSpeed : 1) as 0 | 1 | 2 | 4 });
  }, []);
  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}
