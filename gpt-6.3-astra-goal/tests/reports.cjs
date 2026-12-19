// Exercise the offline reports with local files only. They must still be
// usable next to the game, without a server or the original test machine.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chromium' });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (q) => {
      if (!q.url().startsWith('file:')) errors.push('network access');
    });
    const names = process.argv.length > 2 ? process.argv.slice(2) : ['engine', 'ground', 'motion', 'frames'];
    for (const subject of names) {
      const isMotion = subject === 'motion';
      for (const [width, height] of [
        [1360, 970],
        [390, 844],
        [320, 660],
      ]) {
        await page.setViewportSize({ width, height });
        await page.goto(pathToFileURL(path.join(__dirname, 'results', subject + '.html')).href);
        await page.evaluate(() => document.fonts.ready);
        if (subject === 'engine') {
          const scan = await page.evaluate(async () => {
            const get = (id) => document.getElementById(id);
            const images = new Set(),
              pairs = [];
            let excess = 0;
            for (const mode of get('modes').children) {
              mode.click();
              for (const shot of get('views').children) {
                shot.click();
                const panes = [get('old'), get('new')];
                await Promise.all(panes.map((i) => i.decode()));
                for (const img of panes) images.add(img.src);
                if (
                  get('caption').textContent !== shot.textContent ||
                  !get('rightText').textContent.endsWith(mode.textContent) ||
                  get('info').children.length !== 6 ||
                  /NaN|undefined/.test(document.body.innerText)
                )
                  throw Error('Mismatch in comparison');
                pairs.push(panes.map((i) => i.naturalWidth));
                excess = Math.max(excess, document.documentElement.scrollWidth - innerWidth);
              }
            }
            get('modes').firstChild.click();
            get('views').firstChild.click();
            for (const b of get('steps').children) {
              b.click();
              if (get('cut').value !== b.dataset.v) throw Error('Quick selection');
            }
            get('cut').value = 41;
            get('cut').dispatchEvent(new Event('input'));
            const track = get('film').getBoundingClientRect(),
              handle = get('split').getBoundingClientRect();
            if (Math.abs((handle.left - track.left) / track.width - 0.41) > 0.009)
              throw Error('Comparison handle');
            return {
              n: pairs.length,
              urls: images.size,
              excess,
              smallest: Math.min(...pairs.flat()),
              links: Array.from(document.links, (l) => l.href),
            };
          });
          assert.ok(
            scan.n === 32 && scan.urls === 48 && scan.excess <= 1 && scan.smallest > 500,
            JSON.stringify(scan)
          );
          for (const url of scan.links) assert.ok(fs.existsSync(fileURLToPath(url)), url);
          console.log(subject, width, 'px, comparisons', scan.n, 'JPEG', scan.urls, 'overflow', scan.excess);
          if (process.env.SHOTS) {
            fs.mkdirSync(process.env.SHOTS, { recursive: true });
            await page.screenshot({
              path: path.join(process.env.SHOTS, subject + '-' + width + '.jpg'),
              fullPage: true,
              quality: 92,
            });
          }
          continue;
        }
        if (subject === 'ground') {
          await page.waitForFunction(() => {
            const p = document.getElementById('clip');
            return p.readyState >= 2 && !p.seeking && Math.abs(p.currentTime - 151 / 60) < 0.017;
          });
          const panel = await page.evaluate(() => {
            const get = (id) => document.getElementById(id);
            if (get('old').textContent !== '97' || get('fresh').textContent !== '0') throw Error('Totals');
            const video = get('clip');
            const align = [];
            for (const b of get('layout').children) {
              b.click();
              const pane = get('movie').getBoundingClientRect(),
                f = video.getBoundingClientRect();
              align.push([Math.round(f.width / pane.width), Math.round((pane.x - f.x) / pane.width)]);
            }
            get('layout').children[1].click();
            const ids = [];
            for (const b of get('cuts').children) {
              b.click();
              ids.push(+get('scrub').value);
            }
            const nodes = get('places');
            let n = 0;
            for (const o of nodes.options) {
              nodes.value = o.value;
              nodes.dispatchEvent(new Event('change'));
              n += get('body').children.length;
              if (!get('under').innerText.includes(' 0 ')) throw Error('Counters');
            }
            nodes.value = 0;
            nodes.dispatchEvent(new Event('change'));
            get('cuts').children[0].click();
            get('next').click();
            get('next').click();
            get('prev').click();
            get('rate').value = '.25';
            get('rate').dispatchEvent(new Event('change'));
            return {
              ids,
              align,
              n,
              step: +get('scrub').value,
              rate: video.playbackRate,
              over: Math.max(
                document.documentElement.scrollWidth - innerWidth,
                document.querySelector('.scroller').scrollWidth -
                  document.querySelector('.scroller').clientWidth
              ),
            };
          });
          assert.ok(panel.over <= 1 && panel.n === 108 && panel.rate === 0.25);
          assert.equal(panel.step, panel.ids[0] + 1);
          assert.deepEqual(panel.align, [
            [2, 0],
            [1, 0],
            [2, 1],
          ]);
          assert.equal(new Set(panel.ids).size, 8);
          await page.waitForFunction(() => {
            const v = document.getElementById('clip');
            return v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - 119 / 60) < 0.017;
          });
          const compares = await page.evaluate(async () => {
            const get = (id) => document.getElementById(id);
            const visited = new Set();
            const shots = [get('viewOld'), get('viewNow')];
            for (const b of get('evidence').children) {
              b.click();
              if (get('placeTitle').textContent !== b.textContent) throw Error('Wrong scene');
              const modes = get('levels').hidden ? [null] : get('levels').querySelectorAll('button');
              for (const m of modes) {
                if (m) m.click();
                await Promise.all(shots.map((p) => p.decode()));
                for (const p of shots) {
                  visited.add(p.src);
                  if (p.naturalWidth < 740 || p.naturalHeight < 510) throw Error('Bad render ' + p.src);
                }
                if (document.documentElement.scrollWidth > innerWidth + 1)
                  throw Error('Comparison offscreen');
              }
            }
            get('evidence').firstElementChild.click();
            get('levels').querySelector('button').click();
            await Promise.all(shots.map((p) => p.decode()));
            for (const b of get('options').children) {
              b.click();
              if (get('wipe').value !== b.dataset.split) throw Error('Bad button position');
            }
            get('wipe').value = '41';
            get('wipe').dispatchEvent(new Event('input'));
            const seam = get('comparison').querySelector('.seam').getBoundingClientRect();
            const pair = get('comparison').getBoundingClientRect();
            if (Math.abs((seam.x + 1 - pair.x) / pair.width - 0.41) > 0.01) throw Error('Missing seam');
            return visited.size;
          });
          assert.equal(compares, 18);
          if (process.env.SHOTS) {
            fs.mkdirSync(process.env.SHOTS, { recursive: true });
            await page.screenshot({
              path: path.join(process.env.SHOTS, subject + '-' + width + '.jpg'),
              quality: 93,
              fullPage: true,
            });
            await page.locator('#distance').screenshot({
              path: path.join(process.env.SHOTS, 'distance-' + width + '.jpg'),
              quality: 93,
            });
          }
          await page.click('#play');
          await page.waitForFunction(() => document.getElementById('clip').currentTime > 2.056);
          await page.click('#play');
          assert.ok(await page.evaluate(() => document.getElementById('clip').paused));
          console.log(
            subject,
            width,
            'px, scenes',
            panel.ids.length,
            'measurements',
            panel.n,
            'rendered views',
            compares,
            'frame step and crop OK'
          );
          continue;
        }
        const sample = await page.evaluate((isMotion) => {
          const list = (qs) => Array.from(document.querySelectorAll(qs));
          const read = (id) => document.getElementById(id);
          const click = (q) => q.click();
          const visits = [];
          const urls = new Set();
          let delta = 0;
          function plot() {
            const frame = read('frame');
            const c = document.querySelector('canvas');
            if (c.width < 176 || c.height < 85 || Number(frame.max) < 3) throw Error('No plot');
            if (!isMotion) {
              // Slow software rendering may record the minimum of four
              // intervals. The slider is zero based. Check every sample.
              const row = document.querySelector('#body [aria-pressed="true"]').closest('tr');
              const n = Number(row.cells[2].textContent);
              if (n !== Number(frame.max) + 1 || read('short').hidden !== n >= 20)
                throw Error('Plot length differs from source');
            }
            const state = () => {
              frame.dispatchEvent(new Event('input', { bubbles: true }));
              return read(isMotion ? 'time' : 'point').textContent;
            };
            frame.value = 0;
            const a = state();
            frame.value = frame.max;
            const b = state();
            if (!a || a === b || /NaN|undefined/.test(document.body.innerText))
              throw Error('Moving cursor ' + a + ' ' + b);
            const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let ink = 0;
            for (let i = 3; i < px.length; i += 4) if (px[i] > 170) ink++;
            if (ink < c.width * 0.64) throw Error('Empty canvas');
            visits.push(read('title').textContent);
            const box = document.documentElement;
            delta = Math.max(delta, box.scrollWidth - box.clientWidth);
            for (const a of list('a')) urls.add(a.href);
          }
          const tabs = list('#tabs button');
          for (const [idx, b] of tabs.entries()) {
            click(b);
            if (isMotion) {
              if (idx === 2 || idx === 3) {
                for (const q of list('#knight option')) {
                  read('knight').value = q.value;
                  read('knight').dispatchEvent(new Event('change'));
                  if (read('person').hidden) throw Error('Hidden knight selector');
                  if (idx === 3 && read('r1').textContent.split(' ')[0] !== '0')
                    throw Error('Gait interrupted');
                  plot();
                }
              } else plot();
            } else {
              for (const k of list('#scenes button')) {
                click(k);
                for (const r of list('#body button')) {
                  click(r);
                  plot();
                }
                for (const button of list('#cuts button')) click(button);
              }
            }
          }
          for (const b of list('#tabs button'))
            if (b.scrollWidth > b.clientWidth + 1) throw Error('Clipped ' + b.textContent);
          click(tabs[isMotion ? 2 : 0]);
          return { visits: visits.length, tabs: tabs.length, delta, urls: [...urls] };
        }, isMotion);
        for (const url of sample.urls) assert.ok(fs.existsSync(fileURLToPath(url)), url);
        console.log(subject, width, 'px, views', sample.visits, 'overflow', sample.delta);
        if (process.env.SHOTS) {
          fs.mkdirSync(process.env.SHOTS, { recursive: true });
          await page.screenshot({
            path: path.join(process.env.SHOTS, subject + '-' + width + '.jpg'),
            quality: 91,
            fullPage: true,
          });
        }
        assert.ok(sample.delta <= 1);
        assert.equal(sample.tabs, isMotion ? 6 : 5);
        assert.ok(sample.visits >= (isMotion ? 12 : 47));
        if (isMotion && width === 1360) {
          await page.click('#clip');
          await page.waitForFunction(() => {
            const player = document.getElementById('player');
            return !player.paused && player.currentTime >= 19.98;
          });
          const time = await page.evaluate(() => {
            const player = document.getElementById('player');
            player.pause();
            return player.currentTime;
          });
          assert.ok(time < 23, 'Video did not begin at the march.');
        }
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
