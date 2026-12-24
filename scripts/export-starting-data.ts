// Writes the app's starting data, in the Admin > Settings > Export JSON format, for the
// Lakebase loader. Run: npm run export:starting-data
import { writeFileSync } from 'node:fs';
import { createSeed } from '../src/data/seed';

const out = process.argv[2] ?? 'lakebase/port-nexus-starting-data.json';
writeFileSync(out, JSON.stringify(createSeed(), null, 2) + '\n');
console.log(`Wrote ${out}`);
