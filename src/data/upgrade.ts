// Normalises imported landscapes to the current data model (zone kinds,
// ownership/usage, modules, port assignments). Safe to run more than once.
import type { LandscapeData, System, Zone } from '@/types/domain';
import { PORTS } from './layout';

const developing = (s: System) => s.status === 'Planned' || s.status === 'In Development';

export function upgradeLandscape<T extends Partial<LandscapeData>>(data: T): T {
  const zones: Zone[] = (data.zones ?? []).map((z) => ({ ...z, kind: z.kind ?? (z.theme === 'shared' ? 'shared' : 'division') }));
  const isDivision = (id: string | null | undefined) => !!id && zones.some((z) => z.id === id && z.kind === 'division');

  // Older records had one zone per system: it becomes the display zone, and the owner and
  // first user when that zone is a division. Existing ownership is never overwritten.
  const systems: System[] = (data.systems ?? []).map((s) => {
    const owningZoneId = s.owningZoneId !== undefined ? s.owningZoneId : isDivision(s.zoneId) ? s.zoneId : null;
    const usingZoneIds = Array.isArray(s.usingZoneIds) ? [...new Set(s.usingZoneIds)] : owningZoneId ? [owningZoneId] : [];
    // The go-live year of a built system becomes the year it originated.
    const moveYear = s.yearOriginated === undefined && s.yearIntroduced !== undefined && !developing(s) && s.yearIntroduced <= new Date().getFullYear();
    return {
      ...s,
      owningZoneId,
      usingZoneIds,
      modules: Array.isArray(s.modules) ? s.modules : undefined,
      ...(moveYear ? { yearOriginated: s.yearIntroduced, yearIntroduced: undefined } : {}),
      revamps: Array.isArray(s.revamps) ? s.revamps : [],
      inputs: Array.isArray(s.inputs) ? s.inputs : [],
      outputs: Array.isArray(s.outputs) ? s.outputs : [],
      moduleFlows: Array.isArray(s.moduleFlows) ? s.moduleFlows : [],
    };
  });

  const portIds = new Set(PORTS.map((p) => p.id));
  // Ports were renamed: Tuas Port is now Jurong Port and Queenstown Port is PSA.
  const rename = (name: string) => name.replace(/^Tuas Berth/, 'Jurong Port Berth').replace(/^Queenstown Berth/, 'PSA Berth');
  const berths = (data.berths ?? []).map((b, i) => ({ ...(portIds.has(b.portId) ? b : { ...b, portId: PORTS[i % PORTS.length].id }), name: rename(b.name) }));
  const ships = (data.ships ?? []).map((s, i) => (portIds.has(s.portId) ? s : { ...s, portId: PORTS[i % PORTS.length].id }));

  const users = Array.isArray(data.users) ? data.users : [];
  const userIds = new Set(users.map((u) => u.id));
  // Team members must be known users.
  const withTeams = systems.map((s) => ({ ...s, teamUserIds: (s.teamUserIds ?? []).filter((id) => userIds.has(id)) }));

  return { ...data, users, zones, systems: withTeams, berths, ships };
}
