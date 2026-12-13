// Static check for the standalone distribution. No network, browser, package
// installation or neighbouring repositories required. --record regenerates
// the manifest for an intentionally revised build.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { relative, resolve, join, dirname, sep } = require('node:path');
const assert = require('node:assert/strict');
const { Script } = require('node:vm');
const root = resolve(__dirname, '..');
const file = (name) => join(root, name);
const read = (name) => fs.readFileSync(file(name), 'utf8');
const normalize = (p) => p.split(sep).join('/');
const manifest = file('tests/results/runtime.sha256');
const files = ['index.html', 'style.css', 'pass.css', 'valley.css', 'steel.css'];
function walk(dir) {
  for (const item of fs.readdirSync(file(dir), { withFileTypes: true })) {
    if (item.name === '.DS_Store' || item.name.startsWith('._')) continue;
    const name = dir + '/' + item.name;
    if (item.isDirectory()) walk(name);
    else {
      assert.ok(item.isFile(), 'link or special file in runtime ' + name);
      files.push(name);
    }
  }
}
for (const key of ['assets', 'media', 'src']) walk(key);
const inventory = new Set(files);
function expectFile(parent, ref) {
  if (ref.startsWith('data:') || ref.startsWith('#')) return;
  assert.ok(!ref.startsWith('/') && !ref.includes(':'), 'outside distribution ' + ref);
  const name = normalize(relative(root, resolve(dirname(file(parent)), ref)));
  assert.ok(inventory.has(name), 'missing runtime reference ' + ref + ' from ' + parent);
}
const html = read('index.html');
for (const [, ref] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) expectFile('index.html', ref);
const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((q) => q[1]);
assert.equal(scripts.length, new Set(scripts).size, 'duplicate scripts');
const index = new Set(scripts);
assert.match(read('src/sound.js'), /assets\/music\.js/);
index.add('assets/music.js');
for (const path of files) {
  if (/^(?:src\/[^/]+|assets\/.+)\.js$/.test(path)) {
    assert.ok(index.has(path), 'unused script or data pack ' + path);
    new Script(read(path), { filename: path });
  }
  if (path.endsWith('.css')) {
    for (const [, ref] of read(path).matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) expectFile(path, ref);
  }
}
const notes = ['README.md', 'PLAYTEST.md', 'CREDITS.md', 'tools/VOICES.md', 'tools/frontier/README.md'];
for (const note of notes) {
  for (const [, link] of read(note).matchAll(/\]\(([^()]+)\)/g)) {
    if (link.includes('://') || link.startsWith('#')) continue;
    const local = resolve(dirname(file(note)), link.split('#')[0]);
    assert.ok(local.startsWith(root + sep) && fs.existsSync(local), 'broken link ' + link + ' in ' + note);
  }
}
let size = 0;
const contents = files
  .sort()
  .map((name) => {
    const b = fs.readFileSync(file(name));
    assert.ok(b.length > 0, 'empty file ' + name);
    size += b.length;
    return createHash('sha256').update(b).digest('hex') + '  ' + name + '\n';
  })
  .join('');
if (process.argv.includes('--record')) fs.writeFileSync(manifest, contents);
const expected = fs.readFileSync(manifest, 'utf8');
if (expected !== contents) {
  const prior = new Set(expected.trimEnd().split('\n'));
  const current = new Set(contents.trimEnd().split('\n'));
  for (const item of prior) if (!current.has(item)) console.error('Changed or missing', item.slice(66));
  for (const item of current) if (!prior.has(item)) console.error('New or changed', item.slice(66));
  process.exitCode = 1;
} else
  console.log(
    'Verified ' +
      files.length +
      ' runtime files, ' +
      size +
      ' bytes, ' +
      scripts.length +
      ' startup scripts, dynamic score, CSS and documentation links.'
  );
