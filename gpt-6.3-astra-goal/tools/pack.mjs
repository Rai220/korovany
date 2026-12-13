// Optional authoring step. The shipped game runs from a file URL without a bundler or server.
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = resolve(process.argv[2] || join(root, '../../rizzi_3d/fable_5_2'));
const modules = join(source, 'node_modules');
const { build } = createRequire(join(source, 'package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'src/rizzi/runtime.js')],
  nodePaths: [modules],
  outfile: join(root, 'assets/three.js'),
  minify: true,
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2021',
  legalComments: 'inline',
});
const get = (file) => readFileSync(join(source, 'public', file));
const manifest = JSON.parse(get('animations/manifest.json'));
const data = { 'rizzi.vrm': get('models/rizzi.vrm').toString('base64') };
const keys =
  'walk walk_brisk jog run sprint roll crouch_idle crouch_walk slide_loop dance swim_idle swim_fwd'.split(
    ' '
  );
for (const k of Object.keys(manifest.clips)) if (!keys.includes(k)) delete manifest.clips[k];
for (const name of ['idle_loop', ...keys]) {
  const file = name + '.vrma';
  data[file] = get('animations/' + file).toString('base64');
}
writeFileSync(
  join(root, 'assets/rizzi.js'),
  '// VRM + VRMA; provenance in CREDITS.md.\nwindow.RizziData=' + JSON.stringify({ manifest, data }) + ';\n'
);
