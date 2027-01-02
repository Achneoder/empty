// Rechnet die Vergangenheit und speichert jeden vierten Tag in src/past/: npm run past
//
// Nötig, wenn ein neuer vierter Tag dazugekommen ist. Ändern sich dabei schon
// gespeicherte Tage, hat jemand die Regeln eines alten Dings geändert.
import { mkdir, writeFile } from 'node:fs/promises';
import { pack } from './src/past/pack.js';
import { things } from './src/things/index.js';
import { createHistory } from './src/world.js';

const EVERY = 4;
const folder = new URL('src/past/', import.meta.url);
const history = createHistory(things);
const days = [];
for (let day = EVERY; day <= things.length; day += EVERY) days.push(day);

await mkdir(folder, { recursive: true });
for (const day of days) {
  const text = pack(history.at(day));
  await writeFile(new URL(`day${day}.js`, folder), `export default ${JSON.stringify(text)};\n`);
}
await writeFile(new URL('index.js', folder), [
  '// Von save-past.js geschrieben, nicht von Hand ändern.',
  "import { unpack } from './pack.js';",
  ...days.map((day) => `import day${day} from './day${day}.js';`),
  '',
  `export const saved = [${days.map((day) => `day${day}`).join(', ')}].map(unpack);`,
  '',
].join('\n'));
