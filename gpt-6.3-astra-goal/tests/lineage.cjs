// Check the embedded avatar and movement set byte-for-byte against the
// optional Fable checkout. This is for a maintainer rebuilding an avatar.
const { resolve, join } = require('node:path');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const root = resolve(__dirname, '..');
const dir = resolve(process.argv[2] || join(root, '../../rizzi_3d/fable_5_2/public'));
const src = readFileSync(join(root, 'assets/rizzi.js'), 'utf8');
const pack = JSON.parse(src.split('window.RizziData=')[1].trim().slice(0, -1));
const full = JSON.parse(readFileSync(join(dir, 'animations/manifest.json')));
const expected = ['rizzi.vrm', 'idle_loop.vrma', ...Object.values(pack.manifest.clips).map((q) => q.file)];
assert.deepEqual(Object.keys(pack.data).sort(), expected.sort());
assert.equal(expected.length, 14);
for (const [name, entry] of Object.entries(pack.manifest.clips)) assert.deepEqual(entry, full.clips[name]);
for (const [name, buffer] of Object.entries(pack.data)) {
  const raw = Buffer.from(buffer, 'base64');
  const original = readFileSync(join(dir, name.endsWith('.vrm') ? 'models' : 'animations', name));
  assert.equal(Buffer.compare(original, raw), 0, name + ' differs from source');
  const { length } = raw;
  assert.equal(raw.readUInt32LE(8), length, 'GLB declared length');
  console.log(name, length, createHash('sha256').update(raw).digest('hex'));
}
console.log('Fable matches its packaged movement and avatar files:', expected.length);
