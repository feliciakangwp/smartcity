// Read-only facts about a system shared by the Port World panel and the Systems page:
// its age and lifecycle, and its input / output data with the tally check.
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { LEGACY_AGE_YEARS, type System } from '@/types/domain';
import { ageBaseYear, buildState } from '@/lib/systemAge';
import { brokenReason, dataFlowPairs, flowsFor, moduleFlowPairs, moduleName, moduleNeeds, type DataFlowPair } from '@/lib/dataFlows';
import { Chip } from '@/components/ui';
import { useViewer } from '@/store/viewer';

export function BuildSummary({ system }: { system: System }) {
  const b = buildState(system);
  const base = ageBaseYear(system);
  if (b.developing)
    return (
      <div className="flex flex-col gap-1.5" aria-label="Build progress">
        <div className="flex justify-between text-sm">
          <span className="font-semibold">{b.progress === 0 ? 'Not started' : 'Under development'}</span>
          <span className="num text-ink-700">
            {b.progress}% developed{system.yearIntroduced ? ` · target ${system.yearIntroduced}` : ''}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={b.progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-harbor-500" style={{ width: `${b.progress}%` }} />
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-1.5 text-sm text-ink-700">
      <p className="flex flex-wrap items-center gap-1.5">
        {system.yearOriginated ? (
          <span>
            Originated <b>{system.yearOriginated}</b>
          </span>
        ) : (
          <span className="text-ink-500">Year originated not recorded</span>
        )}
        {b.age !== null && (
          <span>
            · <b className="num">{b.age}</b> year{b.age === 1 ? '' : 's'}
            {base?.from === 'revamp' ? ` since the ${base.year} revamp` : ''}
          </span>
        )}
      </p>
      <p className="flex flex-wrap gap-1.5">
        {b.decommissioned ? (
          <Chip color="#b45309">Decommission{system.decommissionYear ? ` · ${system.decommissionYear}` : ''}</Chip>
        ) : b.legacy ? (
          <Chip color="#9a6b4f">Old infrastructure (over {LEGACY_AGE_YEARS} years) · fully built</Chip>
        ) : b.age !== null ? (
          <Chip color="#22c3e6">New · fully built</Chip>
        ) : (
          <Chip>Fully built</Chip>
        )}
      </p>
      {(system.revamps?.length ?? 0) > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs" aria-label="Revamps">
          {[...system.revamps!]
            .sort((a, b) => b.year - a.year)
            .map((r) => (
              <li key={r.id}>
                <b className="num">Revamped {r.year}</b>
                {r.areas ? ` · ${r.areas}` : ''}
                {r.useForAge ? <span className="text-ink-500"> (used for the years of the system)</span> : null}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

/** Input and output data for one system, each with its tally status. */
export function DataFlowList({
  system,
  systems,
  onSelect,
}: {
  system: System;
  /** Active systems, including `system`. */
  systems: System[];
  onSelect?: (id: string) => void;
}) {
  const viewer = useViewer();
  // Team mates see only the data exchanged with the systems in their team.
  const pairs = dataFlowPairs(systems).filter((p) => viewer.canSeeFlow(p.fromId, p.toId));
  const { incoming, outgoing } = flowsFor(system.id, pairs);
  const byId = new Map(systems.map((s) => [s.id, s]));
  const name = (id: string) => byId.get(id)?.acronym ?? 'Unknown';
  const broken = [...incoming, ...outgoing].filter((p) => p.status !== 'ok').length;
  const notBuilt = [...incoming, ...outgoing].filter((p) => !p.built).length;

  const item = (p: DataFlowPair, dir: 'in' | 'out') => {
    const other = dir === 'in' ? p.fromId : p.toId;
    const ok = p.status === 'ok';
    // Each data item, preferring this system's own listing, with any modules named on it.
    const fromSys = byId.get(p.fromId);
    const toSys = byId.get(p.toId);
    const rows =
      (dir === 'in' && p.inputRows.length) || (dir === 'out' && !p.outputRows.length)
        ? p.inputRows.map((r) => ({ data: r.data, fromMod: moduleName(fromSys, r.fromModuleId), toMod: moduleName(toSys, r.moduleId), notBuilt: r.built === false }))
        : p.outputRows.map((r) => ({ data: r.data, fromMod: moduleName(fromSys, r.moduleId), toMod: moduleName(toSys, r.toModuleId), notBuilt: r.built === false }));
    return (
      <li key={`${p.fromId}>${p.toId}`}>
        <button
          type="button"
          disabled={!onSelect}
          onClick={() => onSelect?.(other)}
          className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm enabled:hover:bg-harbor-50"
        >
          {dir === 'in' ? <ArrowDownLeft className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" aria-hidden /> : <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" aria-hidden />}
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-ink-500">
              {dir === 'in' ? 'from' : 'to'} <b className="font-semibold text-ink-700">{name(other)}</b>
            </span>
            {rows.map((r, k) => (
              <span key={k} className="block">
                <span className="font-medium">{r.data}</span>
                {r.notBuilt && <span className="ml-1.5 whitespace-nowrap rounded bg-amber-100 px-1.5 py-px text-[11px] font-semibold text-amber-800">Not built yet</span>}
                {(r.fromMod || r.toMod) && (
                  <span className="block text-xs text-ink-500">
                    {r.fromMod ?? 'any module'} → {r.toMod ?? 'any module'}
                  </span>
                )}
              </span>
            ))}
            {!ok && <span className="mt-0.5 block text-xs font-semibold text-red-700">Broken link. {brokenReason(p, name)}</span>}
          </span>
          {ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Tally matches" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Broken link" />
          )}
        </button>
      </li>
    );
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Input and output data">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Input and output data</h3>
        <span className="flex flex-wrap justify-end gap-1">
          {notBuilt > 0 && <Chip color="#b45309">{notBuilt} not built yet</Chip>}
          {broken > 0 ? <Chip color="#dc2626">{broken} broken link{broken === 1 ? '' : 's'}</Chip> : incoming.length + outgoing.length > 0 ? <Chip color="#1f9d55">Tally matches</Chip> : null}
        </span>
      </div>
      <div>
        <h4 className="text-xs font-semibold text-ink-500">Input data ({incoming.length})</h4>
        {incoming.length ? <ul>{incoming.map((p) => item(p, 'in'))}</ul> : <p className="px-2 py-1 text-sm text-ink-500">None recorded.</p>}
      </div>
      <div>
        <h4 className="text-xs font-semibold text-ink-500">Output data ({outgoing.length})</h4>
        {outgoing.length ? <ul>{outgoing.map((p) => item(p, 'out'))}</ul> : <p className="px-2 py-1 text-sm text-ink-500">None recorded.</p>}
      </div>
    </section>
  );
}

const NOT_BUILT_TAG = 'whitespace-nowrap rounded bg-amber-100 px-1.5 py-px text-[11px] font-semibold text-amber-800';

/** Shown to a team mate looking at a system outside their teams. */
export function RestrictedNote({ system }: { system: System }) {
  return (
    <p className="rounded-md border border-ink-200 bg-harbor-50/60 px-3 py-2 text-xs text-ink-700">
      You see the details of the systems in your team. For {system.acronym}, only the data it exchanges with your systems is shown.
    </p>
  );
}

/** Whether a module is built and, for a built module, the data it needs that is not available yet. */
export function ModuleBuildNote({ system, systems, moduleId }: { system: System; systems: System[]; moduleId: string }) {
  const mod = system.modules?.find((m) => m.id === moduleId);
  if (!mod) return null;
  if (mod.built === false) return <span className={`self-start ${NOT_BUILT_TAG}`}>Not built yet</span>;
  const needs = moduleNeeds(system, systems, moduleId);
  // Only modules of systems with some module not built are tagged as built, to keep complete systems quiet.
  const mixed = system.modules!.some((m) => m.built === false);
  if (!mixed && !needs.length) return null;
  return (
    <span className="flex flex-col gap-0.5 text-xs">
      <span className="self-start whitespace-nowrap rounded bg-emerald-100 px-1.5 py-px text-[11px] font-semibold text-emerald-800">Built</span>
      {needs.length > 0 && (
        <>
          <span className="font-semibold text-amber-800">Needs data not available yet ({needs.length}):</span>
          <ul className="list-disc pl-4 text-ink-700">
            {needs.map((n, k) => (
              <li key={k}>
                {n.data} <span className="text-ink-500">from {n.from}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </span>
  );
}

/** The system's modules: what each does, and the data passed between them. */
export function ModuleList({
  system,
  systems = [system],
  selectedId,
  onSelect,
}: {
  system: System;
  /** Active systems, to name where needed data comes from. */
  systems?: System[];
  selectedId?: string | null;
  onSelect?: (moduleId: string | null) => void;
}) {
  const modules = system.modules ?? [];
  if (!modules.length) return null;
  const flows = moduleFlowPairs(system);
  const name = (id: string) => moduleName(system, id) ?? '?';
  return (
    <section className="flex flex-col gap-2" aria-label="Modules">
      <h3 className="text-sm font-semibold">Modules ({modules.length})</h3>
      <ul className="flex flex-col gap-1">
        {modules.map((m) => {
          const on = m.id === selectedId;
          const sends = (system.outputs ?? []).filter((o) => o.moduleId === m.id).length + flows.filter((f) => f.fromModuleId === m.id).length;
          const gets = (system.inputs ?? []).filter((i) => i.moduleId === m.id).length + flows.filter((f) => f.toModuleId === m.id).length;
          return (
            <li key={m.id}>
              <button
                type="button"
                disabled={!onSelect}
                aria-pressed={onSelect ? on : undefined}
                onClick={() => onSelect?.(on ? null : m.id)}
                className={`flex w-full flex-col rounded-md border px-2 py-1.5 text-left text-sm ${on ? 'border-nexus-400 bg-nexus-100' : 'border-transparent enabled:hover:bg-harbor-50'}`}
              >
                <span className="font-medium">{m.name}</span>
                {m.description && <span className="text-xs text-ink-700">{m.description}</span>}
                <ModuleBuildNote system={system} systems={systems} moduleId={m.id} />
                {(sends > 0 || gets > 0) && (
                  <span className="text-xs text-ink-500">
                    Sends {sends} · receives {gets}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {flows.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-ink-500">Data between modules ({flows.length})</h4>
          <ul className="flex flex-col gap-1 px-2 py-1 text-sm">
            {flows.map((f) => (
              <li key={`${f.fromModuleId}>${f.toModuleId}`}>
                <span className="font-medium">{f.data.join(', ')}</span>
                {!f.built && <span className={`ml-1.5 ${NOT_BUILT_TAG}`}>Not built yet</span>}
                <span className="block text-xs text-ink-500">
                  {name(f.fromModuleId)} → {name(f.toModuleId)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
