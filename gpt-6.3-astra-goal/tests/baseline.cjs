// Rebuild the old playable code for local motion and pacing comparisons.
// Unchanged files are copied from the current release. The old voice bank
// is a byte-identical prefix. Neither videos nor external downloads are
// needed by the comparison harness. Never write into an existing directory.
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');
const project = path.join(__dirname, '..');
const flags = process.argv.slice(2);
const profile = path.join(
  __dirname,
  'results',
  'profiles',
  flags.includes('--saga')
    ? 'before-saga'
    : flags.includes('--engine')
      ? 'before-engine'
      : flags.includes('--field')
        ? 'before-field'
        : flags.includes('--slope')
          ? 'before-slope'
          : 'before-hunt'
);
const catalogue = fs
  .readFileSync(profile + '.sha256', 'utf8')
  .trimEnd()
  .split('\n')
  .map((line) => {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    assert.ok(match, 'Malformed manifest');
    const [, hash, name] = match;
    assert.ok(
      !path.isAbsolute(name) && !name.split(/[\\/]/).some((k) => !k || k === '.' || k === '..'),
      'Unsafe path'
    );
    return { hash, name };
  })
  .filter((entry) => !entry.name.startsWith('media/'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const pack = flags.includes('--record');
const requested = flags.find((q) => !q.startsWith('--'));
if (!requested) throw Error('Pass a new empty path for the comparison build.');
const folder = path.resolve(requested);
const archive = profile + '.br';
const files = pack
  ? {}
  : JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(archive), { maxOutputLength: 8e6 }));
if (!pack) {
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  fs.mkdirSync(folder);
}
let reused = 0;
for (const { hash, name } of catalogue) {
  const target = path.join(folder, name);
  const shipped = fs.readFileSync(path.join(project, name));
  if (pack) {
    const original = fs.readFileSync(target);
    assert.equal(sha(original), hash, name);
    if (sha(shipped) === hash) {
      reused++;
      continue;
    }
    if (name === 'assets/voices.js') {
      const cut = original.length - 3;
      assert.ok(original.subarray(0, cut).equals(shipped.subarray(0, cut)));
      files[name] = { cut, tail: original.subarray(cut).toString('ascii') };
    } else files[name] = original.toString('base64');
  } else {
    const change = files[name];
    let result = shipped;
    if (!change) reused++;
    else if (typeof change === 'string') result = Buffer.from(change, 'base64');
    else {
      assert.equal(name, 'assets/voices.js');
      result = Buffer.concat([shipped.subarray(0, change.cut), Buffer.from(change.tail, 'ascii')]);
    }
    assert.equal(sha(result), hash, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, result, { flag: 'wx' });
  }
}
if (pack)
  fs.writeFileSync(
    archive,
    zlib.brotliCompressSync(JSON.stringify(files), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } })
  );
console.log(
  pack ? 'Recorded' : 'Restored',
  catalogue.length,
  'gameplay files,',
  reused,
  'unchanged. SHA-256 verified. No movies.'
);
