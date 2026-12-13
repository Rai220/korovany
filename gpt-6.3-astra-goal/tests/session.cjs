// Optional lighter serial runner. Share the engine, never pages, storage,
// save slots or the JavaScript environment. No connection to a user's tabs.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { join } = require('node:path');
const { launchOptions } = require('./browser.cjs');
(async () => {
  const engine = await chromium.launchServer({ ...launchOptions(), host: '127.0.0.1', port: 0 });
  try {
    const address = engine.wsEndpoint();
    if (new URL(address).hostname !== '127.0.0.1') throw Error('Loopback only');
    console.log('Serial run with one temporary Chromium process. Separate browser context for each check.');
    const suite = spawn(process.execPath, [join(__dirname, 'run.cjs'), ...process.argv.slice(2)], {
      env: { ...process.env, KOROVANY_TEST_CLIENT: address },
      stdio: 'inherit',
    });
    const [code] = await once(suite, 'exit');
    process.exitCode = code ?? 1;
  } finally {
    await engine.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
