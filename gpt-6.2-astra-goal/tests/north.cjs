'use strict';
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href;
  const suites = ['farlands', 'fronts', 'horse-range', 'northern-road', 'north-travelers'];
  const requested = process.argv.slice(2);
  if (requested.some((name) => !suites.includes(name))) throw new Error('Сценарии: ' + suites.join(', '));
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    for (const name of requested.length ? requested : suites) {
      console.log('Проверка', name);
      await require('./' + name + '.cjs')(browser, url);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
