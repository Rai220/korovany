'use strict';

const assert = require('node:assert/strict');
const river = require('../flood-sim.js');

const site = (id) => river.sites.find((s) => s.id === id);
const path = (coordinates) => coordinates.map(([x, z]) => ({ x, z }));

// Ordinary helm inputs only. Each waypoint marks a visible bend, landing or clear water between hazards.
const east = path([
  [10, 49],
  [20, 38],
  [22, 27],
  [22, 7],
  [21, -8],
  [18, -25],
  [13, -39],
  [4, -54],
]);
const west = path([
  [-9, 49],
  [-20.8, 37],
  [-23, 26],
  [-23.5, 13],
  [-23.5, 0],
  [-23, -18],
  [-22, -32],
  [-15, -43],
  [4, -54],
]);
const dt = 1 / 30;

function helm(s, waypoint, stop) {
  const dx = waypoint.x - s.x,
    dz = waypoint.z - s.z;
  const distance = Math.hypot(dx, dz);
  // Lead the turn against the measured sideways drift.
  const lead = Math.min(0.67, distance / 6);
  const bearing = Math.atan2(dx - s.vx * lead, -(dz - s.vz * lead));
  const turn = bearing - s.yaw;
  const yaw = Math.atan2(Math.sin(turn), Math.cos(turn));
  const brake = (stop && distance < 5 && Math.hypot(s.vx, s.vz) > 1.9) || Math.abs(yaw) > 0.72;
  return {
    steer: Math.abs(yaw - s.turn * 0.17) < 0.035 ? 0 : Math.sign(yaw - s.turn * 0.17),
    throttle: brake ? 0 : 1,
    brake,
  };
}

function steerCourse(s, points, track = []) {
  for (let index = 0; index < points.length; index++) {
    const w = points[index],
      start = s.time,
      landing = index === points.length - 1;
    const arrived = () =>
      Math.hypot(w.x - s.x, w.z - s.z) <= (landing ? 2.95 : 2.65) && (!landing || river.speed(s) < 2.5);
    for (let i = 0; !arrived() && i < 1600 && s.phase === 'active'; i++) {
      river.step(s, helm(s, w, landing), dt);
      if (i % 15 === 0) track.push([s.x, s.z, river.channel(s.x, s.z)]);
    }
    assert(
      arrived(),
      'Cannot reach waypoint ' +
        JSON.stringify({
          w,
          start,
          x: s.x,
          z: s.z,
          yaw: s.yaw,
          hull: s.hull,
          phase: s.phase,
          time: s.time,
          speed: river.speed(s),
        }),
    );
  }
  return track;
}

function boardOrUnload(s, id) {
  const a = river.action(s);
  assert(a?.enabled && a.id === id, JSON.stringify({ id, a, s }));
  return river.interact(s);
}

function fullTrip(first = 'east') {
  const s = river.create(),
    visited = [];
  // An eastern first sortie takes both residents and returns down the western arm past the medicine.
  if (first === 'east') {
    steerCourse(s, east.slice(0, 4), visited);
    assert.equal(boardOrUnload(s, 'roof').type, 'board');
    steerCourse(s, east.slice(4), visited);
    boardOrUnload(s, 'loft');
    steerCourse(s, west.slice(5, -1).reverse(), visited);
    assert.equal(river.action(s).reason, 'full');
    assert.equal(river.interact(s), null);
    steerCourse(s, [...west.slice(0, 5).reverse(), site('home')], visited);
    assert.deepEqual(boardOrUnload(s, 'home').ids, ['roof', 'loft']);
    steerCourse(s, west.slice(0, 6), visited);
    boardOrUnload(s, 'mill');
    steerCourse(s, [...west.slice(0, 5).reverse(), site('home')], visited);
  } else {
    // Counterclockwise: medicines first, take Timofey, then fetch Aglaya.
    steerCourse(s, west.slice(0, 6), visited);
    boardOrUnload(s, 'mill');
    steerCourse(s, west.slice(6), visited);
    boardOrUnload(s, 'loft');
    steerCourse(s, [...east.slice(0, -1).reverse(), site('home')], visited);
    assert.deepEqual(boardOrUnload(s, 'home').ids, ['mill', 'loft']);
    steerCourse(s, east.slice(0, 4), visited);
    boardOrUnload(s, 'roof');
    steerCourse(s, [...east.slice(0, 3).reverse(), site('home')], visited);
  }
  assert.equal(boardOrUnload(s, 'home').id, 'full');
  assert.deepEqual(s.delivered.slice().sort(), ['loft', 'mill', 'roof']);
  assert.deepEqual(river.restore(river.pack(s)), s);
  assert.equal(river.interact(s), null);
  assert.equal(river.finish(s), null);
  assert(s.hull > 50 && s.time < river.limit - 30);
  for (const name of ['east', 'west']) assert(visited.filter((p) => p[2] === name).length > 12);
  return {
    first,
    seconds: +s.time.toFixed(1),
    travelled: +s.travel.toFixed(1),
    hull: +s.hull.toFixed(1),
    hits: s.hits,
  };
}

function verify() {
  const a = river.create(),
    b = river.create();
  for (let i = 0; i < 600; i++) river.step(a, { throttle: 1, steer: i < 180 ? 0.4 : 0 }, 1 / 60);
  for (let i = 0; i < 120; i++) river.step(b, { throttle: 1, steer: i < 36 ? 0.4 : 0 }, 1 / 12);
  assert.deepEqual(river.pack(a), river.pack(b));
  const saved = JSON.parse(JSON.stringify(river.pack(a)));
  assert.deepEqual(river.restore(saved), a);
  for (const m of [
    { ...saved, x: 1e9 },
    { ...saved, phase: 'void' },
    { ...saved, cargo: ['roof', 'roof'] },
    { ...saved, hull: NaN },
    { ...saved, delivered: ['toString'] },
    { ...saved, delivered: [['roof']] },
    { ...saved, cargo: ['roof'], delivered: ['roof'] },
  ])
    assert.equal(river.restore(m), null);

  const turning = river.create();
  river.step(turning, { steer: 1 }, 2);
  assert(turning.yaw > 1.9 && Math.hypot(turning.x, turning.z - 65) < 1.6);
  const astern = river.create();
  river.step(astern, { throttle: -1 }, 0.95);
  assert(astern.z > 66 && astern.vz > 1);
  const drift = river.create();
  drift.moored = false;
  river.step(drift, {}, 5);
  assert(drift.z > 65.4);
  assert(river.current(21, 10, 180).z > river.current(-21, 10, 180).z * 1.7);
  assert(river.current(21, 10, 230).z > river.current(21, 10, 10).z * 1.4);

  const ref = river.create();
  steerCourse(ref, east.slice(0, 4));
  const idling = river.restore(river.pack(ref));
  ref.vx = 3.0;
  ref.vz = 0;
  assert.equal(river.action(ref).reason, 'speed');
  assert.equal(river.interact(ref), null);
  river.step(ref, { brake: true }, 0.55);
  assert(river.speed(ref) < 1.2);
  assert.equal(boardOrUnload(ref, 'roof').type, 'board');
  const heavy = river.restore(river.pack(ref));
  assert(river.draft(heavy) > river.draft(idling) + 0.06);
  Object.assign(idling, { x: heavy.x, z: heavy.z, yaw: heavy.yaw, vx: 0, vz: 0, turn: 0 });
  river.step(heavy, { throttle: 1 }, 0.8);
  river.step(idling, { throttle: 1 }, 0.8);
  assert(river.speed(heavy) < river.speed(idling) * 0.84);
  const stopLoaded = river.speed(heavy),
    stopEmpty = river.speed(idling);
  river.step(heavy, { brake: true }, 0.4);
  river.step(idling, { brake: true }, 0.4);
  assert(river.speed(heavy) / stopLoaded > river.speed(idling) / stopEmpty);

  steerCourse(ref, [...east.slice(0, 3).reverse(), site('home')]);
  boardOrUnload(ref, 'home');
  assert.equal(river.action(ref).kind, 'finish');
  const lastSortie = river.restore(river.pack(ref));
  steerCourse(lastSortie, west.slice(0, 6));
  boardOrUnload(lastSortie, 'mill');
  river.step(lastSortie, {}, river.limit);
  assert.deepEqual(
    [lastSortie.outcome, lastSortie.reason, lastSortie.delivered],
    ['partial', 'crest', ['roof']],
  );
  assert.deepEqual(river.restore(river.pack(lastSortie)), lastSortie);

  const partial = river.finish(ref);
  assert.deepEqual([partial.id, ref.reason, ref.delivered], ['partial', 'return', ['roof']]);
  const failed = river.create();
  river.step(failed, {}, river.limit + 2);
  assert.deepEqual([failed.phase, failed.outcome, failed.reason], ['ended', 'failed', 'crest']);
  assert.deepEqual(river.restore(river.pack(failed)), failed);
  const retry = river.create();
  assert.equal(retry.phase, 'active');
  assert.equal(retry.hull, 100);
  assert.deepEqual(retry.delivered, []);
  const impact = river.create();
  // Approach the bow of the refuge pier using a reverse stroke; the physical piles must stop the hull.
  river.step(impact, { throttle: -1 }, 3.8);
  assert(impact.hits > 0 && impact.hull < 100 && impact.z < 68, JSON.stringify(impact));
  const wreck = river.create();
  wreck.hull = 1;
  river.step(wreck, { throttle: -1 }, 3.8);
  assert.equal(wreck.reason, 'hull');
  assert.equal(wreck.outcome, 'failed');
  const shallow = river.create(),
    deep = river.create();
  const coast = river.banks(50).left;
  for (const [boat, distance] of [
    [shallow, 1.28],
    [deep, 6.6],
  ]) {
    Object.assign(boat, { x: coast + distance, z: 50, moored: false, cargo: ['roof', 'loft'], vz: -3 });
    river.step(boat, {}, 0.5);
  }
  assert(river.depth(shallow.x, shallow.z, 0) < river.draft(shallow));
  assert(river.depth(shallow.x, shallow.z, 260) > river.draft(shallow));
  assert(river.speed(shallow) < river.speed(deep) * 0.75);
  const results = [fullTrip('east'), fullTrip('west')];
  console.log(
    'PASS two rescue circuits, flow, helm, inertia, grounding, capacity, all outcomes, replay and save continuity',
    JSON.stringify(results),
  );
}

module.exports = { east, west, site, helm, steerCourse, fullTrip };
if (require.main === module) verify();
