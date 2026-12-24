// POLARIS starting data, taken from the POLARIS living functional specification
// ("System Architecture & Interfaces" and "Integration & Reconciliation Discovery").
// Of POLARIS' modules, Debt Management and Fees & Maintenance are built; the others are not
// yet, so data between modules counts as built only when both modules are. Every interface
// with another system is recorded on both systems (so the tally matches) and marked not built
// yet. CES is Customs eServices. Traders and "other systems" are not recorded.
import type { DataInput, DataOutput, ModuleFlow, System, SystemModule } from '@/types/domain';
import { ecustomsModuleId, uid } from './seed-ids';

const S = (n: number) => uid('b0', n);
const FINANCE = uid('a0', 4);

export const POLARIS_ID = S(6);
const TRADENET = S(2);
const KIOSK = S(7);
const CUSTOMS_SG = S(8);
const C2IS = S(9);
const ECUSTOMS = S(10);
const CES = S(1); // Customs eServices
const MAS = S(11);
const AGD = S(12);
const MOF = S(13);
const DBS = S(14);
const UOB = S(15);
const AXS = S(16);
const ACCESS = S(17);
const DAGS = S(18);
/** eCustoms' RGI module. */
const RGI = ecustomsModuleId('RGI');

const M = { debt: uid('e2', 1), fees: uid('e2', 2), billing: uid('e2', 3), payment: uid('e2', 4), recon: uid('e2', 5), dashboard: uid('e2', 6) };

/** POLARIS modules that are built. */
const BUILT_MODULES = new Set([M.debt, M.fees]);

/** POLARIS modules and what each covers, used by Finance. */
export const POLARIS_MODULES = (): SystemModule[] =>
  (
    [
      [M.debt, 'Debt Management', 'Debt records, write-off, CFR and reports.'],
      [M.fees, 'Fees & Maintenance', 'Fees, rates, exchange rates and duties.'],
      [M.billing, 'Billing', 'Manual fees, credit notes and bill versions.'],
      [M.payment, 'Payment', 'Ad hoc, instalment and late payment.'],
      [M.recon, 'Reconciliation', 'Payment interfaces and reconciliation. Discovery pending.'],
      [M.dashboard, 'Report Dashboard', 'Reporting. Discovery pending.'],
    ] as const
  ).map(([id, name, description]) => ({ id, name, description, usingZoneIds: [FINANCE], built: BUILT_MODULES.has(id) }));

/** Data passed between POLARIS modules. */
export const POLARIS_MODULE_FLOWS = (): ModuleFlow[] =>
  (
    [
      [M.fees, M.billing, 'Fee selection, GST and default classification'],
      [M.fees, M.payment, 'Instalment and arrears rates'],
      [M.billing, M.debt, 'Bill amount, classification, due date; cancellation'],
      [M.payment, M.debt, 'Payment and balance updates'],
      [M.debt, M.payment, 'Outstanding balance, due date, agreement and penalty mapping'],
      [M.billing, M.recon, 'Billing and expected collections'],
      [M.payment, M.recon, 'Recorded payments and references'],
      [M.recon, M.payment, 'Reconciled payments'],
      [M.recon, M.billing, 'Payment reconciliation'],
      [M.recon, M.debt, 'Payment reconciliation'],
    ] as const
  ).map(([fromModuleId, toModuleId, data], i) => ({ id: uid('f2', i + 1), fromModuleId, toModuleId, data }));

interface Interface {
  from: string;
  fromModule?: string;
  to: string;
  toModule?: string;
  data: string;
}

/** Interfaces between POLARIS and other systems (not built yet). New entries go at the end: the position is the row id. */
const INTERFACES: Interface[] = [
  { from: ECUSTOMS, fromModule: RGI, to: POLARIS_ID, toModule: M.billing, data: 'Trader email address' },
  { from: CUSTOMS_SG, to: POLARIS_ID, toModule: M.recon, data: 'Already paid transaction details' },
  { from: KIOSK, to: POLARIS_ID, toModule: M.recon, data: 'Payment information' },
  { from: TRADENET, to: POLARIS_ID, toModule: M.recon, data: 'Already paid transaction details' },
  { from: TRADENET, to: POLARIS_ID, toModule: M.payment, data: 'GIRO application information (receiving module to verify)' },
  { from: C2IS, to: POLARIS_ID, toModule: M.debt, data: 'Composition sum and case reference' },
  { from: C2IS, to: POLARIS_ID, toModule: M.recon, data: 'Payment records' },
  { from: POLARIS_ID, fromModule: M.recon, to: C2IS, data: 'Matched payment / settlement feedback' },
  { from: POLARIS_ID, fromModule: M.fees, to: TRADENET, data: 'Fee reference data' },
  { from: POLARIS_ID, fromModule: M.fees, to: CUSTOMS_SG, data: 'Fee reference data' },
  { from: MAS, to: POLARIS_ID, toModule: M.fees, data: 'Exchange rates (XML import used for population and testing until the interface is available)' },
  { from: POLARIS_ID, fromModule: M.debt, to: MOF, data: 'CFR reports via Finance (transmission unconfirmed)' },
  { from: DBS, to: POLARIS_ID, toModule: M.recon, data: 'Collection results / bank statement' },
  { from: UOB, to: POLARIS_ID, toModule: M.recon, data: 'Collection results / bank statement' },
  { from: AXS, to: POLARIS_ID, toModule: M.recon, data: 'Payment information' },
  { from: ACCESS, to: POLARIS_ID, toModule: M.payment, data: 'Duty/GST payment instruction' },
  { from: POLARIS_ID, fromModule: M.payment, to: DBS, data: 'Batch payment instructions (conditional on IBG decision)' },
  { from: POLARIS_ID, fromModule: M.recon, to: AGD, data: 'Accounting journals and collector statement for posting (proposed direction)' },
  { from: AGD, to: POLARIS_ID, toModule: M.recon, data: 'Approved refund payment voucher (proposed direction)' },
  { from: CES, to: POLARIS_ID, toModule: M.recon, data: 'Already paid transaction details' },
  { from: POLARIS_ID, fromModule: M.fees, to: CES, data: 'Fee reference data' },
  { from: DAGS, to: POLARIS_ID, toModule: M.recon, data: 'Default payments for DA grading (receiving module to verify)' },
];

/** Marks which of POLARIS' spec modules are built (Debt Management, Fees & Maintenance) and which are not yet. */
export function stampPolarisModulesBuilt(systems: System[]): System[] {
  const spec = new Set(Object.values(M));
  return systems.map((s) =>
    s.id === POLARIS_ID ? { ...s, modules: (s.modules ?? []).map((m) => (spec.has(m.id) ? { ...m, built: BUILT_MODULES.has(m.id) } : m)) } : s,
  );
}

/**
 * Adds POLARIS' modules, module flows and interfaces to the given systems. Rows are added
 * by id only when missing, so anything already recorded (or edited) is left alone.
 */
export function withPolarisInterfaces(systems: System[]): System[] {
  const ids = new Set(systems.map((s) => s.id));
  if (!ids.has(POLARIS_ID)) return systems;
  const inputs = new Map<string, DataInput[]>();
  const outputs = new Map<string, DataOutput[]>();
  INTERFACES.forEach((f, i) => {
    if (!ids.has(f.from) || !ids.has(f.to)) return;
    const input: DataInput = { id: uid('f1', i + 1), data: f.data, fromSystemId: f.from, moduleId: f.toModule, fromModuleId: f.fromModule, built: false };
    const output: DataOutput = { id: uid('f3', i + 1), data: f.data, toSystemId: f.to, moduleId: f.fromModule, toModuleId: f.toModule, built: false };
    inputs.set(f.to, [...(inputs.get(f.to) ?? []), input]);
    outputs.set(f.from, [...(outputs.get(f.from) ?? []), output]);
  });
  const addMissing = <T extends { id: string }>(have: T[] | undefined, add: T[]) => {
    const seen = new Set((have ?? []).map((x) => x.id));
    return [...(have ?? []), ...add.filter((x) => !seen.has(x.id))];
  };
  return systems.map((s) => {
    const next = { ...s, inputs: addMissing(s.inputs, inputs.get(s.id) ?? []), outputs: addMissing(s.outputs, outputs.get(s.id) ?? []) };
    if (s.id !== POLARIS_ID) return next;
    // Modules the spec describes keep any name or usage already recorded; their description is filled in when blank.
    const specModules = POLARIS_MODULES();
    const modules = addMissing(
      (s.modules ?? []).map((m) => ({ ...m, description: m.description || specModules.find((x) => x.id === m.id)?.description })),
      specModules,
    );
    return { ...next, modules, moduleFlows: addMissing(s.moduleFlows, POLARIS_MODULE_FLOWS()) };
  });
}
