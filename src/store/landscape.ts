// Landscape records (zones, systems, integrations, journeys, maritime config).
// Demo Mode persists to localStorage; Phase 4 swaps in the Supabase adapter.
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { AppUser, Integration, LandscapeData, PlatformSettings, SimulationSettings, System, Zone } from '@/types/domain';
import { stampPolarisModulesBuilt, withPolarisInterfaces } from '@/data/polarisInterfaces';
import { createSeed, externalZones, interfaceSystems, ECUSTOMS_ID, ECUSTOMS_MODULES, POLARIS_ID, POLARIS_MODULES, SEED_VERSION } from '@/data/seed';
import { upgradeLandscape } from '@/data/upgrade';
import { DEMO_STORAGE_KEY } from '@/lib/datasource';

const now = () => new Date().toISOString();
const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

// Storage that never throws (private windows, blocked storage).
const safeStorage: StateStorage = {
  getItem: (k) => {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  setItem: (k, v) => {
    try { localStorage.setItem(k, v); } catch { /* storage unavailable */ }
  },
  removeItem: (k) => {
    try { localStorage.removeItem(k); } catch { /* storage unavailable */ }
  },
};

export type NewSystem = Omit<System, 'id' | 'createdAt' | 'updatedAt' | 'archived'>;
export type NewZone = Omit<Zone, 'id' | 'createdAt' | 'updatedAt' | 'archived' | 'sortOrder'>;
export type NewUser = Pick<AppUser, 'name' | 'email' | 'role'>;

interface Actions {
  addZone: (z: NewZone) => string;
  updateZone: (id: string, patch: Partial<Zone>) => void;
  archiveZone: (id: string, archived?: boolean) => void;
  moveZoneOrder: (id: string, dir: -1 | 1) => void;
  addSystem: (s: NewSystem) => string;
  updateSystem: (id: string, patch: Partial<System>) => void;
  archiveSystem: (id: string, archived?: boolean) => void;
  updateIntegration: (id: string, patch: Partial<Integration>) => void;
  addUser: (u: NewUser) => string;
  updateUser: (id: string, patch: Partial<NewUser>) => void;
  /** Removes the user and takes them off every system team. */
  removeUser: (id: string) => void;
  setPlatform: (patch: Partial<PlatformSettings>) => void;
  setSimulation: (patch: Partial<SimulationSettings>) => void;
  expandMap: () => void;
  importData: (data: LandscapeData) => void;
  resetDemo: () => void;
}

export type LandscapeStore = LandscapeData & Actions;

export const useLandscape = create<LandscapeStore>()(
  persist(
    (set, get) => ({
      ...createSeed(),

      addZone: (z) => {
        const id = newId();
        const sortOrder = Math.max(0, ...get().zones.map((x) => x.sortOrder)) + 1;
        set((s) => ({ zones: [...s.zones, { ...z, id, sortOrder, createdAt: now(), updatedAt: now(), archived: false }] }));
        return id;
      },
      updateZone: (id, patch) =>
        set((s) => ({ zones: s.zones.map((z) => (z.id === id ? { ...z, ...patch, updatedAt: now() } : z)) })),
      archiveZone: (id, archived = true) =>
        set((s) => ({ zones: s.zones.map((z) => (z.id === id ? { ...z, archived, updatedAt: now() } : z)) })),
      moveZoneOrder: (id, dir) =>
        set((s) => {
          const list = [...s.zones].sort((a, b) => a.sortOrder - b.sortOrder);
          const i = list.findIndex((z) => z.id === id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= list.length) return {};
          [list[i], list[j]] = [list[j], list[i]];
          return { zones: list.map((z, k) => ({ ...z, sortOrder: k + 1 })) };
        }),

      addSystem: (sys) => {
        const id = newId();
        set((s) => ({ systems: [...s.systems, { ...sys, id, createdAt: now(), updatedAt: now(), archived: false }] }));
        return id;
      },
      updateSystem: (id, patch) =>
        set((s) => ({ systems: s.systems.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now() } : x)) })),
      archiveSystem: (id, archived = true) =>
        set((s) => ({ systems: s.systems.map((x) => (x.id === id ? { ...x, archived, updatedAt: now() } : x)) })),

      updateIntegration: (id, patch) =>
        set((s) => ({ integrations: s.integrations.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now() } : x)) })),

      addUser: (u) => {
        const id = newId();
        set((s) => ({ users: [...s.users, { ...u, id, createdAt: now(), updatedAt: now(), archived: false }] }));
        return id;
      },
      updateUser: (id, patch) => set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...patch, updatedAt: now() } : u)) })),
      removeUser: (id) =>
        set((s) => ({
          users: s.users.filter((u) => u.id !== id),
          systems: s.systems.map((x) => (x.teamUserIds?.includes(id) ? { ...x, teamUserIds: x.teamUserIds.filter((u) => u !== id), updatedAt: now() } : x)),
        })),

      setPlatform: (patch) => set((s) => ({ platform: { ...s.platform, ...patch } })),
      setSimulation: (patch) => set((s) => ({ simulation: { ...s.simulation, ...patch } })),
      expandMap: () =>
        set((s) => ({
          platform: { ...s.platform, mapRings: Math.min(Math.max(...s.plots.map((p) => p.ring)), s.platform.mapRings + 1) },
        })),

      importData: (data) => set({ ...upgradeLandscape(data), version: SEED_VERSION }),
      resetDemo: () => set({ ...createSeed() }),
    }),
    {
      name: DEMO_STORAGE_KEY,
      version: SEED_VERSION,
      storage: createJSONStorage(() => safeStorage),
      // v3 re-laid the port on a map of Singapore and replaced the placeholder systems, so
      // older saved layouts (whose plots no longer exist) restart from the new seed. Branding is kept.
      migrate: (persisted, version) => {
        const state = persisted as Partial<LandscapeData>;
        if (version < 3) return { ...createSeed(), platform: { ...createSeed().platform, ...(state.platform ?? {}), mapRings: 0 } } as LandscapeStore;
        // v5: TradeNet 5.0 is a new system at 0%, not a live one. Only the untouched seed record is corrected.
        if (version < 5 && state.systems) {
          const seedTn5 = createSeed().systems.find((s) => s.acronym === 'TradeNet5.0')!;
          state.systems = state.systems.map((s) =>
            s.id === seedTn5.id && s.status === 'Live' && s.yearIntroduced === 2025 && s.buildProgress === undefined
              ? { ...s, status: seedTn5.status, yearIntroduced: seedTn5.yearIntroduced, buildProgress: seedTn5.buildProgress, businessPurpose: seedTn5.businessPurpose }
              : s,
          );
        }
        // v8: the starting data for development. eCustoms gets its 12 named modules and POLARIS
        // its two, and every data integration and flow is cleared, to be added along the way.
        if (version < 8 && state.systems) {
          state.integrations = [];
          state.journeys = [];
          state.systems = state.systems.map((s) => ({
            ...s,
            inputs: [],
            outputs: [],
            moduleFlows: [],
            ...(s.id === ECUSTOMS_ID ? { modules: ECUSTOMS_MODULES(), usingZoneIds: [], description: createSeed().systems.find((x) => x.id === ECUSTOMS_ID)!.description } : {}),
            ...(s.id === POLARIS_ID ? { modules: POLARIS_MODULES() } : {}),
          }));
        }
        // v9: POLARIS' modules, module flows and interfaces from its functional specification.
        // Added by id, so rows the user already has (or edited) are kept.
        if (version < 9 && state.systems) state.systems = withPolarisInterfaces(state.systems);
        // v10: zones for external systems (other ministries/agencies, banks, AXS, ACCESS) on the
        // outer plots, which are opened; their systems and DAGS; POLARIS' remaining interfaces; and
        // which POLARIS modules are built. Records the user already has are kept.
        if (version < 10 && state.systems && state.zones) {
          const zones = state.zones;
          const taken = new Set(zones.filter((z) => !z.archived).map((z) => z.plotId));
          const plots = state.plots ?? createSeed().plots;
          for (const z of externalZones()) {
            if (zones.some((x) => x.id === z.id)) continue;
            // The planned plot, or else any free plot, so a zone the user placed is never covered.
            const plot = !taken.has(z.plotId) ? z.plotId : plots.find((p) => !taken.has(p.id))?.id;
            if (!plot) continue;
            taken.add(plot);
            zones.push({ ...z, plotId: plot });
          }
          const ringOf = new Map(plots.map((p) => [p.id, p.ring]));
          const ring = Math.max(0, ...zones.filter((z) => !z.archived).map((z) => ringOf.get(z.plotId) ?? 0));
          if (state.platform) state.platform = { ...state.platform, mapRings: Math.max(state.platform.mapRings ?? 0, ring) };
          const zoneIds = new Set(zones.map((z) => z.id));
          const have = new Set(state.systems.map((s) => s.id));
          state.systems = [...state.systems, ...interfaceSystems().filter((s) => !have.has(s.id) && zoneIds.has(s.zoneId))];
          state.systems = withPolarisInterfaces(stampPolarisModulesBuilt(state.systems));
        }
        // v11: DAGS is built and has been live since 2017. Only an untouched record is filled in.
        if (version < 11 && state.systems) {
          const dags = createSeed().systems.find((s) => s.acronym === 'DAGS')!;
          state.systems = state.systems.map((s) =>
            s.id === dags.id
              ? {
                  ...s,
                  yearOriginated: s.yearOriginated ?? dags.yearOriginated,
                  description: s.description === 'Year originated is not recorded yet.' ? dags.description : s.description,
                }
              : s,
          );
        }
        // v12: Customs eServices goes by CES. Only the untouched acronym is renamed.
        if (version < 12 && state.systems) {
          const ces = createSeed().systems.find((s) => s.acronym === 'CES')!;
          const clash = state.systems.some((s) => s.id !== ces.id && s.acronym.toUpperCase() === 'CES');
          if (!clash) state.systems = state.systems.map((s) => (s.id === ces.id && s.acronym === 'eServices' ? { ...s, acronym: 'CES' } : s));
        }
        // v13: a small plot beside the Banks plot; AXS moves there if it is still on its original plot.
        if (version < 13 && state.plots && state.zones) {
          const seed = createSeed();
          const annex = seed.plots.find((p) => p.label === 'Sembawang Annex')!;
          if (!state.plots.some((p) => p.id === annex.id)) state.plots = [...state.plots, annex];
          const axs = seed.zones.find((z) => z.name === 'AXS')!;
          const jurongWest = seed.plots.find((p) => p.label === 'Jurong West')!;
          const annexFree = !state.zones.some((z) => !z.archived && z.plotId === annex.id);
          if (annexFree) state.zones = state.zones.map((z) => (z.id === axs.id && z.plotId === jurongWest.id ? { ...z, plotId: annex.id, updatedAt: now() } : z));
        }
        // v13: users and system teams arrive (normalised in upgradeLandscape).
        return upgradeLandscape(state) as LandscapeStore;
      },
      partialize: (s) => {
        const { users, zones, plots, systems, integrations, journeys, ships, berths, simulation, platform, version } = s;
        return { users, zones, plots, systems, integrations, journeys, ships, berths, simulation, platform, version };
      },
    },
  ),
);

export function exportLandscape(): LandscapeData {
  const { users, zones, plots, systems, integrations, journeys, ships, berths, simulation, platform, version } = useLandscape.getState();
  return { users, zones, plots, systems, integrations, journeys, ships, berths, simulation, platform, version };
}

/** Light structural check before importing a JSON export. */
export function validateImport(raw: unknown): { ok: true; data: LandscapeData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'The file is not a Port Nexus export.' };
  const d = raw as Partial<LandscapeData>;
  for (const key of ['zones', 'plots', 'systems', 'integrations', 'journeys', 'ships', 'berths'] as const) {
    if (!Array.isArray(d[key])) return { ok: false, error: `The export is missing "${key}".` };
  }
  const zoneIds = new Set(d.zones!.map((z) => z.id));
  const orphan = d.systems!.find((s) => !zoneIds.has(s.zoneId));
  if (orphan) return { ok: false, error: `System "${orphan.name}" points to a zone that is not in the file.` };
  return { ok: true, data: upgradeLandscape({ ...createSeed(), ...(d as LandscapeData) }) };
}
