// Dashboard figures, all derived from stored records. Nothing here is operational telemetry.
import type { Integration, Journey, System, Zone } from '@/types/domain';
import { CRITICALITIES, MECHANISMS, SYSTEM_CATEGORIES, SYSTEM_STATUSES } from '@/types/domain';
import { buildState } from './systemAge';
import { brokenLinks, dataFlowPairs, moduleName } from './dataFlows';

export interface Landscape {
  zones: Zone[];
  systems: System[];
  integrations: Integration[];
  journeys: Journey[];
}

export const activeZones = (zones: Zone[]) => zones.filter((z) => !z.archived).sort((a, b) => a.sortOrder - b.sortOrder);
export const activeSystems = (systems: System[], zones: Zone[]) => {
  const ids = new Set(activeZones(zones).map((z) => z.id));
  return systems.filter((s) => !s.archived && ids.has(s.zoneId));
};
export const activeIntegrations = (ints: Integration[], systems: System[]) => {
  const ids = new Set(systems.map((s) => s.id));
  return ints.filter((i) => !i.archived && ids.has(i.sourceId) && ids.has(i.destinationId));
};

// ---------- ownership and usage ----------
export const divisionZones = (zones: Zone[]) => activeZones(zones).filter((z) => z.kind === 'division');

/** Using divisions that are still active divisions. */
export function usingDivisions(s: System, zones: Zone[], moduleId?: string | null) {
  const ok = new Set(divisionZones(zones).map((z) => z.id));
  const mod = moduleId ? s.modules?.find((m) => m.id === moduleId) : undefined;
  // A system's users include everyone who uses any of its modules.
  const ids = mod ? mod.usingZoneIds : [...new Set([...s.usingZoneIds, ...(s.modules ?? []).flatMap((m) => m.usingZoneIds)])];
  return ids.filter((id) => ok.has(id));
}
/** Owning division if it is still an active division, otherwise null (unassigned). */
export function owningDivision(s: System, zones: Zone[]) {
  return s.owningZoneId && divisionZones(zones).some((z) => z.id === s.owningZoneId) ? s.owningZoneId : null;
}
/** Derived, never stored: a system is shared when two or more divisions use it. */
export const isShared = (s: System, zones: Zone[]) => usingDivisions(s, zones).length >= 2;
export const inSharedZone = (s: System, zones: Zone[]) => zones.some((z) => z.id === s.zoneId && z.kind === 'shared');
/** Systems of other agencies, banks and service providers, shown in an external zone. They have no owning division. */
export const isExternal = (s: System, zones: Zone[]) => zones.some((z) => z.id === s.zoneId && z.kind === 'external');

export type SystemFilter = 'all' | 'owned' | 'shared' | 'unassigned';
export function matchesFilter(s: System, zones: Zone[], f: SystemFilter) {
  if (f === 'owned') return owningDivision(s, zones) !== null;
  if (f === 'unassigned') return owningDivision(s, zones) === null && !isExternal(s, zones);
  if (f === 'shared') return isShared(s, zones) || inSharedZone(s, zones);
  return true;
}

const countBy = <T,>(items: T[], key: (t: T) => string, order: readonly string[]) =>
  order.map((name) => ({ name, value: items.filter((i) => key(i) === name).length }));

/**
 * Overview figures. They track Customs' own systems and zones only; external systems (other
 * ministries, agencies, banks, providers) are left out of the counts and charts. They are kept
 * in `allSystems`, and data flows and integrations with them still count, because they show
 * which data Customs systems receive from or send to them.
 */
export function summarise(l: Landscape) {
  const zones = activeZones(l.zones).filter((z) => z.kind !== 'external');
  const allSystems = activeSystems(l.systems, l.zones);
  const systems = allSystems.filter((s) => !isExternal(s, l.zones));
  const integrations = activeIntegrations(l.integrations, allSystems).filter((i) => systems.some((s) => s.id === i.sourceId || s.id === i.destinationId));
  const zoneOf = new Map(systems.map((s) => [s.id, s.zoneId]));
  const journeys = l.journeys.filter((j) => !j.archived);

  const degree = new Map<string, { in: number; out: number }>();
  for (const s of systems) degree.set(s.id, { in: 0, out: 0 });
  for (const i of integrations) {
    const out = degree.get(i.sourceId);
    const into = degree.get(i.destinationId);
    if (out) out.out++;
    if (into) into.in++;
  }

  const divisions = divisionZones(l.zones);
  const shared = systems.filter((s) => isShared(s, l.zones) || inSharedZone(s, l.zones));
  const multiUse = systems.filter((s) => isShared(s, l.zones));
  // Usage by a division other than the owner (unassigned owners count every user).
  const crossUsage = systems.flatMap((s) => usingDivisions(s, l.zones).filter((z) => z !== owningDivision(s, l.zones)).map((z) => ({ system: s, zoneId: z })));

  const flows = dataFlowPairs(allSystems);
  const broken = brokenLinks(flows);

  return {
    zones,
    systems,
    allSystems,
    integrations,
    flows,
    broken,
    journeys,
    shared,
    multiUse,
    byOwner: [
      ...divisions.map((z) => ({ name: z.name, value: systems.filter((s) => owningDivision(s, l.zones) === z.id).length, color: z.color })),
      { name: 'Unassigned', value: systems.filter((s) => owningDivision(s, l.zones) === null).length, color: '#94a3b8' },
    ],
    crossUsageByDivision: divisions
      .map((z) => ({ name: z.name, value: crossUsage.filter((c) => c.zoneId === z.id).length, color: z.color }))
      .filter((d) => d.value > 0),
    totals: {
      sharedSystems: shared.length,
      dataFlows: flows.length,
      brokenLinks: broken.length,
      multiDivision: multiUse.length,
      crossDivisionUsage: crossUsage.length,
      zones: zones.length,
      systems: systems.length,
      integrations: integrations.length,
      publishedJourneys: journeys.filter((j) => j.published).length,
      crossDivision: integrations.filter((i) => zoneOf.get(i.sourceId) !== zoneOf.get(i.destinationId)).length,
    },
    byZone: zones.map((z) => ({ name: z.name, value: systems.filter((s) => s.zoneId === z.id).length, color: z.color })),
    byCategory: countBy(systems, (s) => s.category, SYSTEM_CATEGORIES).filter((d) => d.value > 0),
    byStatus: countBy(systems, (s) => s.status, SYSTEM_STATUSES),
    byCriticality: countBy(systems, (s) => s.criticality, CRITICALITIES),
    byAge: (() => {
      const st = systems.map(buildState);
      return [
        { name: 'Old infrastructure (over 5 years)', value: st.filter((b) => b.legacy && !b.decommissioned).length, color: '#9a6b4f' },
        { name: 'Decommission', value: st.filter((b) => b.decommissioned).length, color: '#b45309' },
        { name: 'New (5 years or less)', value: st.filter((b) => !b.legacy && !b.developing && b.age !== null).length, color: '#22c3e6' },
        { name: 'Under development', value: st.filter((b) => b.developing).length, color: '#e0a21a' },
        { name: 'Year not recorded', value: st.filter((b) => !b.developing && !b.decommissioned && b.age === null).length, color: '#94a3b8' },
      ].filter((d) => d.value > 0);
    })(),
    byMechanism: countBy(integrations, (i) => i.mechanism, MECHANISMS).filter((d) => d.value > 0),
    mostConnected: systems
      .map((s) => ({ system: s, ...degree.get(s.id)!, total: degree.get(s.id)!.in + degree.get(s.id)!.out }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6),
  };
}

export const STATUS_COLORS: Record<string, string> = {
  Planned: '#94a3b8',
  'In Development': '#3b9cf0',
  Live: '#1f9d55',
  Enhancement: '#22c3e6',
  Sunsetting: '#e0a21a',
  Decommission: '#b45309',
  Retired: '#64748b',
};

export interface ImpactItem {
  data: string;
  /** Module of the selected system that sends or receives the data, when recorded. */
  ownModule?: string;
}

export interface ImpactEntry {
  /** True when some link between the two systems is built. */
  built: boolean;
  /** The data exchanged (data flows and integration names). */
  items: ImpactItem[];
  /** Modules of the other system that take part, when recorded. */
  modules: string[];
}

interface Dependency {
  from: string;
  to: string;
  built: boolean;
  /** Data with the sending and receiving modules. */
  items: { data: string; fromModule?: string; toModule?: string }[];
}

/**
 * Direct dependencies only. Upstream = systems that feed this system; downstream = systems it
 * feeds. Taken from integrations and from the input / output data on systems. A data flow whose
 * interface is not built yet, or a planned integration, still counts, marked not built.
 */
export function impactOf(systemId: string, integrations: Integration[], systems: System[] = []): { upstream: Map<string, ImpactEntry>; downstream: Map<string, ImpactEntry> } {
  const byId = new Map(systems.map((s) => [s.id, s]));
  const deps: Dependency[] = [];
  for (const i of integrations) {
    const built = i.status !== 'Planned';
    deps.push({ from: i.sourceId, to: i.destinationId, built, items: [{ data: i.name }] });
    if (i.direction === 'bidirectional') deps.push({ from: i.destinationId, to: i.sourceId, built, items: [{ data: i.name }] });
  }
  for (const p of dataFlowPairs(systems)) {
    const from = byId.get(p.fromId);
    const to = byId.get(p.toId);
    // The receiver's listing first; the sender's fills in data the receiver does not list.
    const rows = [
      ...p.inputRows.map((r) => ({ data: r.data, fromModule: moduleName(from, r.fromModuleId), toModule: moduleName(to, r.moduleId) })),
      ...p.outputRows.map((r) => ({ data: r.data, fromModule: moduleName(from, r.moduleId), toModule: moduleName(to, r.toModuleId) })),
    ];
    const items = new Map<string, Dependency['items'][number]>();
    for (const r of rows) {
      const had = items.get(r.data);
      items.set(r.data, { data: r.data, fromModule: had?.fromModule ?? r.fromModule, toModule: had?.toModule ?? r.toModule });
    }
    deps.push({ from: p.fromId, to: p.toId, built: p.built, items: [...items.values()] });
  }

  const result = (dir: 'up' | 'down') => {
    const out = new Map<string, ImpactEntry>();
    for (const d of deps) {
      const other = dir === 'up' ? (d.to === systemId ? d.from : null) : d.from === systemId ? d.to : null;
      if (!other || other === systemId) continue;
      const e = out.get(other) ?? { built: false, items: [], modules: [] };
      const items = d.items.map((x) => ({ data: x.data, ownModule: dir === 'up' ? x.toModule : x.fromModule }));
      const modules = d.items.map((x) => (dir === 'up' ? x.fromModule : x.toModule)).filter((m): m is string => !!m);
      out.set(other, { built: e.built || d.built, items: [...e.items, ...items], modules: [...new Set([...e.modules, ...modules])] });
    }
    return out;
  };
  return { upstream: result('up'), downstream: result('down') };
}

export function integrationsFor(systemId: string, integrations: Integration[]) {
  return {
    incoming: integrations.filter((i) => i.destinationId === systemId || (i.direction === 'bidirectional' && i.sourceId === systemId)),
    outgoing: integrations.filter((i) => i.sourceId === systemId || (i.direction === 'bidirectional' && i.destinationId === systemId)),
  };
}
