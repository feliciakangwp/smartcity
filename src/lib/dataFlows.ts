// Input / output data tally. If system A lists input data from system B, then B must
// list output data to A (and the other way round). A pair where only one side lists the
// flow is a broken link.
import type { DataInput, DataOutput, System } from '@/types/domain';

export type FlowStatus = 'ok' | 'missing-output' | 'missing-input';

export interface DataFlowPair {
  /** Sender (system B). */
  fromId: string;
  /** Receiver (system A). */
  toId: string;
  status: FlowStatus;
  /** False when every row of the pair is marked not built yet: no van runs until it is built. */
  built: boolean;
  /** Data items as the receiver lists them (its inputs). */
  inputs: string[];
  /** Data items as the sender lists them (its outputs). */
  outputs: string[];
  /** The rows behind `inputs` and `outputs`, with any modules named on them. */
  inputRows: DataInput[];
  outputRows: DataOutput[];
}

const key = (from: string, to: string) => `${from}>${to}`;

/** One entry per sender → receiver pair among the given (active) systems. */
export function dataFlowPairs(systems: System[]): DataFlowPair[] {
  const ids = new Set(systems.map((s) => s.id));
  const pairs = new Map<string, DataFlowPair>();
  const get = (fromId: string, toId: string) => {
    const k = key(fromId, toId);
    if (!pairs.has(k)) pairs.set(k, { fromId, toId, status: 'ok', built: true, inputs: [], outputs: [], inputRows: [], outputRows: [] });
    return pairs.get(k)!;
  };
  for (const s of systems) {
    for (const i of s.inputs ?? [])
      if (ids.has(i.fromSystemId) && i.fromSystemId !== s.id) {
        const p = get(i.fromSystemId, s.id);
        p.inputs.push(i.data);
        p.inputRows.push(i);
      }
    for (const o of s.outputs ?? [])
      if (ids.has(o.toSystemId) && o.toSystemId !== s.id) {
        const p = get(s.id, o.toSystemId);
        p.outputs.push(o.data);
        p.outputRows.push(o);
      }
  }
  for (const p of pairs.values()) {
    p.status = !p.outputs.length ? 'missing-output' : !p.inputs.length ? 'missing-input' : 'ok';
    p.built = [...p.inputRows, ...p.outputRows].some((r) => r.built !== false);
  }
  return [...pairs.values()];
}

export const brokenLinks = (pairs: DataFlowPair[]) => pairs.filter((p) => p.status !== 'ok');

/** Pairs in which a system takes part, split by direction. */
export function flowsFor(systemId: string, pairs: DataFlowPair[]) {
  return {
    incoming: pairs.filter((p) => p.toId === systemId),
    outgoing: pairs.filter((p) => p.fromId === systemId),
  };
}

/** Plain-language explanation of a broken link, naming the system that needs updating. */
export function brokenReason(p: DataFlowPair, name: (id: string) => string) {
  return p.status === 'missing-output'
    ? `${name(p.toId)} lists input from ${name(p.fromId)}, but ${name(p.fromId)} does not list output to ${name(p.toId)}.`
    : `${name(p.fromId)} lists output to ${name(p.toId)}, but ${name(p.toId)} does not list input from ${name(p.fromId)}.`;
}

/** Name of a module, or undefined when the system has no such module (any more). */
export const moduleName = (system: Pick<System, 'modules'> | undefined, moduleId?: string) =>
  moduleId ? system?.modules?.find((m) => m.id === moduleId)?.name : undefined;

export interface ModuleFlowPair {
  fromModuleId: string;
  toModuleId: string;
  data: string[];
  /** Built only when both modules are built. */
  built: boolean;
}

/** A module counts as built unless it is marked not built yet. */
export const moduleBuilt = (s: Pick<System, 'modules'>, moduleId: string) => s.modules?.find((m) => m.id === moduleId)?.built !== false;

/** Data a module receives over interfaces or from modules that are not built yet. */
export function moduleNeeds(s: System, systems: System[], moduleId: string): { data: string; from: string }[] {
  const byId = new Map(systems.map((x) => [x.id, x]));
  const fromSystem = (i: DataInput) => {
    const other = byId.get(i.fromSystemId);
    const mod = moduleName(other, i.fromModuleId);
    return `${other?.acronym ?? 'Unknown'}${mod ? ` (${mod})` : ''}`;
  };
  return [
    ...(s.inputs ?? []).filter((i) => i.moduleId === moduleId && i.built === false).map((i) => ({ data: i.data, from: fromSystem(i) })),
    ...(s.moduleFlows ?? [])
      .filter((f) => f.toModuleId === moduleId && !moduleBuilt(s, f.fromModuleId))
      .map((f) => ({ data: f.data, from: moduleName(s, f.fromModuleId) ?? '?' })),
  ];
}

/** Data passed between a system's own modules, one entry per from → to module pair. */
export function moduleFlowPairs(s: Pick<System, 'modules' | 'moduleFlows'>): ModuleFlowPair[] {
  const ids = new Set((s.modules ?? []).map((m) => m.id));
  const pairs = new Map<string, ModuleFlowPair>();
  for (const f of s.moduleFlows ?? []) {
    if (!ids.has(f.fromModuleId) || !ids.has(f.toModuleId) || f.fromModuleId === f.toModuleId) continue;
    const k = `${f.fromModuleId}>${f.toModuleId}`;
    if (!pairs.has(k)) pairs.set(k, { fromModuleId: f.fromModuleId, toModuleId: f.toModuleId, data: [], built: moduleBuilt(s, f.fromModuleId) && moduleBuilt(s, f.toModuleId) });
    pairs.get(k)!.data.push(f.data);
  }
  return [...pairs.values()];
}
