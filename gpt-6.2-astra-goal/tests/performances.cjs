'use strict';
const { chromium } = require('playwright');
const speech = require('./facial-motion.cjs');
const gait = require('./gait-motion.cjs');
const sword = require('./blade-motion.cjs');
const gates = require('./gatehouses.cjs');
const scenes = {
  'facial-motion': speech,
  'gait-motion': gait,
  'blade-motion': sword,
  gatehouses: gates,
  'walk-contact': require('./walk-contact.cjs'),
  'companion-march': require('./companion-march.cjs'),
  'sword-contact': require('./sword-contact.cjs'),
};

(async () => {
  const names = process.argv.length > 2 ? process.argv.slice(2) : ['facial-motion', 'gait-motion', 'blade-motion', 'gatehouses'];
  for (const name of names) if (!Object.hasOwn(scenes, name)) throw Error('Unknown scene: ' + name);
  const url = process.env.GAME_URL || 'http://localhost:8000/gpt-6.2-astra-goal/';
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const name of names) await scenes[name](browser, url);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
