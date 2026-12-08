// Writes the check-in catalog (breeds, toys, accessories, room items, achievements) the backend validates against,
// from the frontend's own lists: node scripts/check-in-catalog.mjs
import {build} from 'esbuild';
import {writeFileSync, mkdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const result = await build({
  entryPoints: [resolve(root, 'src/app/features/check-in/dog/catalog.ts')],
  bundle: true, format: 'esm', platform: 'node', write: false,
});
const url = 'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64');
const {buildCatalog} = await import(url);
const target = resolve(root, '../backend/src/main/resources/check-in/catalog.json');
mkdirSync(dirname(target), {recursive: true});
writeFileSync(target, JSON.stringify(buildCatalog(), null, 2) + '\n');
console.log('Wrote', target);
