'use strict';
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');

// The same authored takes and real skinned vertices can also be sampled on the old build.
module.exports = async function checkFacialMotion(
  browser,
  url = process.env.GAME_URL || pathToFileURL(resolve(__dirname, '../index.html')).href,
) {
  const baseline = process.env.FACE_BASELINE === '1',
    shots = process.env.SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1120, height: 730 } });
  page.setDefaultTimeout(120000);
  const errors = [],
    values = {};
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/WebGLProgram: Shader Error/.test(m.text())) errors.push(m.text());
  });
  try {
    await page.addInitScript(() => {
      localStorage.setItem(
        'korovany.goal.preferences',
        JSON.stringify({ quality: 'balanced', sound: true, voice: 0.9 }),
      );
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) {
        if (/\/assets\/(roles|voice|flood\/sound)\/.+\.mp3/.test(this.src)) window.faceRecording = this;
        return play.apply(this, args);
      };
    });
    await page.goto(url);
    await page.locator('#role-begin:enabled').click();
    await page.waitForFunction(() => typeof prologue !== 'undefined' && prologue?.kind === 'role');
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
    });
    while ((await page.evaluate(() => prologue.shot)) < 2) await page.locator('#role-next').click();
    await page.waitForFunction(
      () =>
        window.faceRecording?.src.includes('scout-tracks') &&
        faceRecording.currentTime > 0.06 &&
        !faceRecording.paused,
    );
    async function capture(stage, label, at) {
      const data = await page.evaluate(
        async ({ stage, at }) => {
          const player = window.faceRecording;
          // Freeze only the media element after observing it advancing normally. Seek to a
          // known vowel or closure in that same recording to make pixel comparisons reproducible.
          player.pause();
          // Some static HTTP servers send complete MP3s without Range support. Give the
          // decoder the identical bytes as a seekable Blob for precise pose measurement.
          if (!player.src.startsWith('blob:')) {
            const raw = await (await fetch(player.src)).blob();
            const loaded = new Promise((done) =>
              player.addEventListener('loadedmetadata', done, { once: true }),
            );
            player.src = URL.createObjectURL(raw);
            player.load();
            await loaded;
          }
          if (Math.abs(player.currentTime - at) > 0.002) {
            await new Promise((done) => {
              player.addEventListener('seeked', done, { once: true });
              player.currentTime = at;
            });
          }
          if (Math.abs(at - player.currentTime) > 0.024)
            throw Error('Audio seek missed ' + at + ' s: ' + player.currentTime);
          let actor, renderer, scene;
          if (stage === 'role') {
            drawRoleOpening(0);
            actor = prologue.cast.get('liora').person;
            renderer = world.renderer;
            scene = world.scene;
          } else {
            actor = dialogueStage.subject;
            renderer = dialogueStage.renderer;
            scene = dialogueStage.scene;
            poseCharacter(actor, 'talk', actor.userData.previousTime || 0);
            renderer.render(scene, dialogueStage.camera);
          }
          actor.updateMatrixWorld(true);
          const mesh = actor.children.find((m) => m.name.startsWith('MI_Superhero')),
            fem = actor.userData.actorStyle.sex === 'Female';
          const anchors = fem ? [1034, 1036] : [468, 1692];
          const ends = anchors.map((i) => mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3())));
          const gap = ends[0].distanceTo(ends[1]) * 1000;
          const lens = new THREE.PerspectiveCamera(30, 1, 0.025, 2000);
          const middle = ends[0].clone().lerp(ends[1], 0.5),
            aim = middle.clone();
          aim.y += 0.035;
          const toward = new THREE.Vector3(0.1, 0.02, 1).applyQuaternion(
            actor.getWorldQuaternion(new THREE.Quaternion()),
          );
          lens.position.copy(aim).addScaledVector(toward, 0.42);
          lens.lookAt(aim);
          lens.updateMatrixWorld();
          const side = 384,
            target = new THREE.WebGLRenderTarget(side, side),
            previous = renderer.getRenderTarget();
          target.texture.colorSpace = THREE.SRGBColorSpace;
          const pixels = new Uint8Array(side * side * 4);
          function read() {
            renderer.setRenderTarget(target);
            renderer.render(scene, lens);
            renderer.readRenderTargetPixels(target, 0, 0, side, side, pixels);
          }
          read();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = side;
          const ctx = canvas.getContext('2d'),
            image = ctx.createImageData(side, side);
          for (let y = 0; y < side; y++)
            image.data.set(pixels.subarray(y * side * 4, (y + 1) * side * 4), (side - y - 1) * side * 4);
          ctx.putImageData(image, 0, 0);
          const imageUrl = canvas.toDataURL();
          let oralPixels = 0,
            escapedPixels = 0;
          // These are the actual shared UV-seam vertices where the outside of each lip
          // turns into its mucosa. The test mask is made from the posed face, not teeth.
          const loop = fem
            ? [
                1740, 1732, 1730, 1728, 4178, 4249, 1034, 3041, 2968, 1322, 1324, 1326, 1334, 3040, 1332, 1330,
                3002, 3016, 1036, 4222, 4206, 1736, 1738, 4243,
              ]
            : [
                1612, 4155, 1592, 1590, 1588, 4164, 468, 2898, 974, 976, 978, 2888, 998, 2897, 986, 984, 2873,
                982, 1692, 1596, 4137, 1598, 1600, 4160,
              ];
          const mask = document.createElement('canvas');
          mask.width = mask.height = side;
          const ink = mask.getContext('2d');
          ink.fillStyle = ink.strokeStyle = '#fff';
          ink.lineWidth = 4;
          ink.beginPath();
          for (const [n, i] of loop.entries()) {
            const v = mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3())).project(lens);
            ink[n === 0 ? 'moveTo' : 'lineTo'](((v.x + 1) * side) / 2, ((v.y + 1) * side) / 2);
          }
          ink.closePath();
          ink.fill();
          ink.stroke();
          const allowed = ink.getImageData(0, 0, side, side).data;
          const interior = actor.getObjectByName('teeth-tongue');
          if (interior) {
            // Tag only inner dental anatomy with an unlit ID colour. The real lips, face,
            // beard, camera and depth buffer occlude it exactly as in the colour render.
            const material = interior.material;
            const id = new THREE.MeshBasicMaterial({ color: 0x00ff00, toneMapped: false });
            id.onBeforeCompile = material.onBeforeCompile;
            id.customProgramCacheKey = material.customProgramCacheKey;
            interior.material = id;
            try {
              read();
              for (let i = 0; i < pixels.length; i += 4)
                if (pixels[i + 1] > 245 && pixels[i] < 9 && pixels[i + 2] < 9) {
                  oralPixels++;
                  if (allowed[i + 3] === 0) escapedPixels++;
                }
            } finally {
              interior.material = material;
              id.dispose();
            }
          }
          renderer.setRenderTarget(previous);
          target.dispose();
          return {
            gap,
            oralPixels,
            escapedPixels,
            shape: [...(mesh.morphTargetInfluences || [])],
            imageUrl,
            voice: realmVoice.speaker,
            at: player.currentTime,
          };
        },
        { stage, at },
      );
      const { imageUrl, ...stats } = data;
      if (shots)
        writeFileSync(join(shots, stage + '-' + label + '.png'), Buffer.from(imageUrl.split(',')[1], 'base64'));
      values[stage + '-' + label] = stats;
      return stats;
    }
    const open = await capture('role', 'vowel', 0.125);
    const round = await capture('role', 'round', 3.42);
    const closed = await capture('role', 'closed', 2.98);
    if (shots) await page.screenshot({ path: join(shots, 'role-conversation.png') });
    if (!baseline) {
      assert.ok(open.gap > 18 && closed.gap < 2, JSON.stringify({ open, closed }));
      assert.ok(open.oralPixels > Math.max(30, closed.oralPixels + 25), JSON.stringify({ open, closed }));
      assert.equal(closed.oralPixels, 0, JSON.stringify(closed));
      for (const capture of [open, round, closed])
        assert.equal(capture.escapedPixels, 0, JSON.stringify(capture));
      assert.ok(round.shape[2] > 0.85 && round.gap < open.gap * 0.64);
      assert.ok(
        await page.evaluate(() =>
          prologue.cast.get('mara').face.every((m) => m.morphTargetInfluences[0] === 0),
        ),
      );
    }
    await page.locator('#opening-skip').click();
    await page.evaluate(() => {
      scene(
        'Обоз',
        'Разговор у дороги',
        0,
        'Возница',
        'Люди на дороге. Прикрой меня. Если помнишь условный сигнал, обойдёмся без боя.',
        [['Закрыть', closeModal]],
      );
    });
    await page.waitForFunction(
      () =>
        window.faceRecording?.src.includes('driver-02') &&
        faceRecording.currentTime > 0.06 &&
        !faceRecording.paused &&
        dialogueStage?.subject,
    );
    const male = await capture('portrait', 'vowel', 4.06);
    if (shots) await page.screenshot({ path: join(shots, 'portrait-conversation.png') });
    const rest = await capture('portrait', 'closed', 4.5);
    if (!baseline) {
      assert.ok(
        male.gap > 18 && rest.gap < 2 && male.oralPixels > rest.oralPixels + 25,
        JSON.stringify({ male, rest }),
      );
      assert.equal(rest.oralPixels, 0, JSON.stringify(rest));
      for (const capture of [male, rest]) assert.equal(capture.escapedPixels, 0, JSON.stringify(capture));
      await page.evaluate(() => {
        closeModal();
        floodShoreTalk('home');
      });
      await page.waitForFunction(
        () =>
          window.faceRecording?.src.includes('home-guide') &&
          faceRecording.currentTime > 0.06 &&
          !faceRecording.paused &&
          dialogueStage.subject?.userData.actorStyle.id.startsWith('ferryman-home'),
      );
      const healer = await capture('ferry', 'vowel', 1.76);
      assert.equal(healer.escapedPixels, 0, JSON.stringify(healer));
      assert.ok(healer.gap > 18 && healer.oralPixels > 25, JSON.stringify(healer));
    }
    assert.deepEqual(errors, []);
    console.log('Facial speech capture', JSON.stringify(values));
    if (shots) writeFileSync(join(shots, 'facial-motion.json'), JSON.stringify(values, null, 2));
  } finally {
    await page.close();
  }
};
