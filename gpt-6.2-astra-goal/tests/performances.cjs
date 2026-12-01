'use strict';
const { chromium } = require('playwright');
const speech = require('./facial-motion.cjs');
const gait = require('./gait-motion.cjs');
const sword = require('./blade-motion.cjs');
const gates = require('./gatehouses.cjs');

(async () => {
  const url = process.env.GAME_URL || 'http://localhost:8000/gpt-6.2-astra-goal/';
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const scene of [speech, gait, sword, gates]) await scene(browser, url);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
