// Stable ids for seeded records, kept apart from seed.ts so other data files can use them.
export const uid = (prefix: string, n: number) => `${prefix}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** eCustoms' 12 modules, in alphabetical order. */
export const ECUSTOMS_MODULE_NAMES = ['RGI', 'RMS', 'SPU', 'TCMS', 'eDW', 'TNI', 'IGH/IGB', 'CAR', 'ICS', 'CLR', 'PCL', 'Common Services'].sort((a, b) =>
  a.localeCompare(b, 'en', { sensitivity: 'base' }),
);
/** Id of an eCustoms module, by name. */
export const ecustomsModuleId = (name: string) => uid('e1', ECUSTOMS_MODULE_NAMES.indexOf(name) + 1);
