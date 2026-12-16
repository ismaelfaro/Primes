// Packs public/ into a single HTML file that opens straight from disk (file://), with no server.
// Run with: npm run build     Output: dist/primes.html
//
// Browsers refuse to load module files from file://, so every module is embedded in the page as a data: URL
// and an import map gives each one a name. The modules themselves run unchanged.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public'), OUT = join(ROOT, 'dist', 'primes.html');
const CSS_TAG = '<link rel="stylesheet" href="css/style.css">';
const JS_TAG = '<script type="module" src="js/main.js"></script>';
const IMPORT = /^((?:import|export)\b[^;'"]*)(['"])\.\/([\w-]+\.js)\2/gm;   // import … from './x.js', import './x.js'

const read = file => readFileSync(join(PUBLIC, file), 'utf8');

/** Returns {html, modules}: the standalone page, and the source of each embedded module by name. */
export function buildStandalone() {
  const modules = new Map(), queue = ['main.js'];
  while (queue.length) {               // follow the imports from the entry point
    const name = queue.pop();
    if (modules.has(name)) continue;
    modules.set(name, read('js/' + name).replace(IMPORT, (_, head, quote, dep) => {
      queue.push(dep);
      return `${head}${quote}primes/${dep}${quote}`;
    }));
  }
  const imports = {};
  for (const [name, src] of modules) imports['primes/' + name] = 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');

  let html = read('index.html');
  const swap = (tag, text) => {
    if (html.split(tag).length !== 2) throw new Error(`index.html must contain exactly one ${tag}`);
    html = html.replace(tag, () => text);
  };
  swap(CSS_TAG, `<style>\n${read('css/style.css')}</style>`);
  swap(JS_TAG, `<script type="importmap">\n${JSON.stringify({imports}, null, 1)}\n</script>\n<script type="module">import 'primes/main.js';</script>`);
  return {html, modules};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {html, modules} = buildStandalone();
  mkdirSync(dirname(OUT), {recursive: true});
  writeFileSync(OUT, html);
  console.log(`dist/primes.html · ${modules.size} modules · ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
}
