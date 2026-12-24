// Who is viewing Port Nexus, for role-based views.
//
// Demo Mode has no per-person sign-in (one shared site password, data kept in this browser),
// so "View as" previews what a user sees. It is not access control: anyone with the site
// password can switch. Enforcing roles needs the shared Supabase database with Supabase Auth.
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AppUser, System } from '@/types/domain';
import { useLandscape } from './landscape';
import { standalone } from '@/lib/datasource';

interface ViewerState {
  /** User being viewed as; null = full admin view. */
  viewAsId: string | null;
  setViewAs: (id: string | null) => void;
}

export const useViewerStore = create<ViewerState>()(
  persist((set) => ({ viewAsId: null, setViewAs: (viewAsId) => set({ viewAsId }) }), {
    name: 'port-nexus.view-as',
    storage: createJSONStorage(() => {
      try {
        return sessionStorage;
      } catch {
        return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
      }
    }),
  }),
);

export interface Viewer {
  /** The user viewed as, or null for the full admin view. */
  user: AppUser | null;
  isAdmin: boolean;
  /** Systems whose team the viewer is in (empty for admins, who see everything). */
  mySystemIds: Set<string>;
  /** Whether the viewer may see this system's details. */
  canSeeSystem: (systemId: string) => boolean;
  /** Whether the viewer may see the details of data between two systems. */
  canSeeFlow: (fromId: string, toId: string) => boolean;
}

export function viewerFor(user: AppUser | null, systems: System[]): Viewer {
  const isAdmin = !user || user.role === 'Admin';
  const mySystemIds = new Set(isAdmin || !user ? [] : systems.filter((s) => s.teamUserIds?.includes(user.id)).map((s) => s.id));
  return {
    user,
    isAdmin,
    mySystemIds,
    canSeeSystem: (id) => isAdmin || mySystemIds.has(id),
    canSeeFlow: (a, b) => isAdmin || mySystemIds.has(a) || mySystemIds.has(b),
  };
}

export function useViewer(): Viewer {
  const viewAsId = useViewerStore((s) => s.viewAsId);
  const users = useLandscape((s) => s.users);
  const systems = useLandscape((s) => s.systems);
  // The share build has no "View as": everyone gets the full view.
  const asUser = standalone ? null : (users.find((u) => u.id === viewAsId) ?? null);
  return useMemo(() => viewerFor(asUser, systems), [asUser, systems]);
}
