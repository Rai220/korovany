// Film the playable introduction from the game camera. After control has
// been handed back, follow Rizzi across the central bridge and up the river.
async function prepareRaid(p) {
  await p.click('#start');
  await p.waitForFunction(
    () => game?.opening && ui.audio.tunes && ui.audio.playing && ui.audio.foley?.clang && !window.timbres,
    null,
    { timeout: 30000 }
  );
  await p.evaluate(async () => {
    const a = ui.audio;
    await a.fields.ready;
    const g = game,
      hero = g.p;
    const herd = g.s.herds[0];
    const stream = g.opening.raid;
    window.tape = {
      events: [],
      start: a.started,
      duration: a.playing.buffer.duration,
      summary: {},
      cows: [],
    };
    const pan = (eye, target, fov, t) => {
      camera.position.copy(eye);
      camera.lookAt(target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      world.update(hero, t);
    };
    window.captureInput = (frame, hz) => {
      const t = (window.shotClock = frame / hz),
        dt = 1 / hz;
      if (a.playing && t >= a.started + a.playing.buffer.duration) {
        // OfflineAudioContext delivers onended only after rendering. End
        // the facial take and release the ducking at its true frame.
        a.playing.onended = null;
        a.playing = null;
        a.speaking = false;
        a.lineCode = null;
      }
      clock += dt;
      let pose;
      if (frame < hz * 12) {
        g.tick(dt);
        pose =
          g.opening?.time < 2.77
            ? 'Rizzi'
            : g.opening?.time < 4.516
              ? 'Uglekryl'
              : g.opening?.time < 6.784
                ? 'Fire'
                : 'Herd';
        if (frame % 15 === 0) tape.cows.push([frame, ...[herd, ...herd.cows].map((q) => [q.tag, q.x, q.z])]);
      } else if (frame < hz * 15.5) {
        if (frame === hz * 12) {
          if (g.opening || herd !== stream.herd || g.prompt?.kind !== 'ride' || !world.barn.heat)
            throw Error('lost prologue handoff');
          tape.summary.handoff = true;
          Object.assign(hero, { x: -3.892, z: 8.631, lift: 0, vy: 0, yaw: PI });
          g.s.yaw = PI;
          g.s.pitch = 0.073;
          g.place(0);
          g.updateCamera();
          ui.keys = { KeyW: true, ShiftLeft: true };
        }
        pose = 'Bridge';
        g.tick(dt);
        const u = smooth(12, 15.5, t);
        const b = walkingSurface(hero.x, hero.z);
        const offset = 0.541 * (1 - u) + 0.091;
        const r = 3.6 + 0.774 * u;
        const eye = vec(hero.x + r * sin(offset), b + 1.262 + 0.793 * u, hero.z + r * cos(offset));
        pan(eye, vec(hero.x - 0.196, b + 1.058 + u * 0.439, hero.z - 0.51), 45.36 + 4.7 * u, g.s.time);
      } else {
        ui.keys = {};
        const local = t < 19.583;
        const u = local ? (t - 15.5) / 4.083 : (t - 19.583) / 4.417;
        pose = local ? 'Iva' : 'Rapids';
        const x = local ? brookX(-31) : 102,
          z = local ? -31 : riverZ(102);
        const eye = local
          ? vec(x + 2.32 - 6.171 * u, 1.872 + 2.02 * u, z + 15.126 - 5.824 * u)
          : vec(x - 11.02 - 5.41 * u, 16.941 - 14.917 * u, z + 9.721 - 10.234 * u);
        const aim = local
          ? vec(x + 0.292 - u * 1.46, 4.146 - 0.778 * u, z + 0.91)
          : vec(x - 1.331, 8.31 - 3.187 * u, z + 1.497 - u);
        hero.x = eye.x;
        hero.z = eye.z;
        hero.lift = max(0, eye.y - 1.39 - walkingSurface(eye.x, eye.z));
        g.s.yaw = angle(eye, aim);
        g.s.time += dt;
        g.s.weather.hour = local ? 11.76 : 13.61 + u * 0.64;
        rizzi.root.visible = false;
        g.actors.get(hero).contact.visible = false;
        pan(eye, aim, local ? 51.12 + 6.87 * u : 61.83 - 7.16 * u, g.s.time);
        g.placeHerds();
      }
      a.music();
      if (tape.events.at(-1)?.[1] !== pose) tape.events.push([frame, pose]);
      tape.summary.seconds = (frame + 1) / hz;
      return { pose, hp: hero.health, contact: false };
    };
  });
}
module.exports = { prepareRaid };
