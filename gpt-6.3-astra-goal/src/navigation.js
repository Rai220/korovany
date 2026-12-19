'use strict';
// The chart is shaded from the collision heightfield, including every river
// terrace and high pass. It is drawn once, then live markers move above it.
const northInk = '#e1c486';
function paintAtlas() {
  const map = canvas(1056, 1056),
    c = map.getContext('2d'),
    n = map.width,
    data = c.createImageData(n, n),
    r = rng(7321),
    s = n / (2 * FIELD);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i / s - FIELD,
        z = j / s - FIELD,
        u = 4 * (j * n + i);
      const h = altitude(x, z),
        a = altitude(x + 0.66, z) - altitude(x - 0.66, z),
        b = altitude(x, z + 0.66) - altitude(x, z - 0.66);
      const depth = min(1, h / 48);
      const contour = (h + 3) % 4;
      const lit = clamp(0.92 + (a + b) * 0.144 + 0.105 * r() + (contour < 0.21 ? -0.127 : 0), 0.52, 1.42);
      const t = smooth(17, 52, h);
      const weights = [
        48 + smooth(10, 83, z) * 42 + smooth(-53, -12, x) * 14,
        90 - smooth(-1, 71, z) * 10,
        74 - 23 * smooth(-15, 40, z) + 12 * smooth(-15, 33, x),
      ];
      data.data[u] = lit * mix(weights[0], 157, t);
      data.data[u + 1] = lit * mix(weights[1], 154, t);
      data.data[u + 2] = lit * mix(weights[2], 151, t);
      data.data[u + 3] = 255;
    }
  c.putImageData(data, 0, 0);
  c.save();
  c.translate(n / 2, n / 2);
  c.scale(s, s);
  c.lineJoin = c.lineCap = 'round';
  for (const p of world.grove.list) {
    c.fillStyle = p.k === 2 ? '#a39547aa' : p.k === 3 ? '#c7716499' : '#071e2693';
    c.beginPath();
    c.moveTo(p.x, p.z - 1.737 * p.s);
    c.lineTo(p.x - 0.97 * p.s, p.z + 0.729);
    c.lineTo(p.x + 0.97 * p.s, p.z + 0.729);
    c.fill();
  }
  for (const spec of riverSpecs) {
    c.beginPath();
    for (let i = 0; i <= FIELD; i++) {
      const w = spec.width(i);
      c.lineTo(spec.x(i) + w * spec.dx, spec.z(i) + w * spec.dz);
    }
    for (let i = FIELD; i >= 0; i--) {
      const w = spec.width(i);
      c.lineTo(spec.x(i) - w * spec.dx, spec.z(i) - w * spec.dz);
    }
    c.closePath();
    c.fillStyle = '#258da0';
    c.fill();
    c.strokeStyle = '#85d6cc';
    c.lineWidth = 0.35;
    c.stroke();
    c.strokeStyle = '#b3ece4';
    c.lineWidth = 0.62;
    for (const [k] of spec.falls) {
      const x = spec.x(k),
        z = spec.z(k);
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.moveTo(x + spec.dz * j - spec.dx * 2.88, z + spec.dx * j - spec.dz * 2.88);
        c.lineTo(x + spec.dz * j + spec.dx * 2.88, z + spec.dx * j + spec.dz * 2.88);
        c.stroke();
      }
    }
  }
  for (const path of [...lanes, ...trailLinks]) {
    c.beginPath();
    c.moveTo(path[0].x, path[0].z);
    for (const v of path) c.lineTo(v.x, v.z);
    if (lanes.includes(path)) c.closePath();
    c.strokeStyle = '#5034278b';
    c.lineWidth = 2.23;
    c.stroke();
    c.strokeStyle = '#deb668';
    c.lineWidth = 1.138;
    c.stroke();
  }
  for (let b of world.blocks)
    if (b.kind === 'wall' || b.kind === 'mill') {
      c.fillStyle = '#d8bf98';
      c.strokeStyle = '#433f2e';
      c.lineWidth = 0.28;
      c.fillRect(b.x - b.w, b.z - b.d, 2 * b.w, 2 * b.d);
      c.strokeRect(b.x - b.w, b.z - b.d, 2 * b.w, 2 * b.d);
    }
  c.restore();
  return map;
}
function mapSymbol(ctx, x, y, r, shape, tint, label, below = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = tint;
  ctx.strokeStyle = '#0a242e';
  ctx.lineWidth = r * 0.219;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (shape === 'dot') ctx.arc(0, 0, r, 0, TAU);
  if (shape === 'pen') {
    ctx.moveTo(-r, r);
    ctx.lineTo(-r, 0);
    ctx.arc(0, 0, r, PI, TAU);
    ctx.lineTo(r, r);
    ctx.lineTo(0.4 * r, r);
    ctx.lineTo(0.4 * r, 0);
    ctx.arc(0, 0, 0.4 * r, 0, PI, true);
    ctx.lineTo(-0.4 * r, r);
    ctx.closePath();
  }
  if (shape === 'diamond') {
    ctx.moveTo(-r, 0);
    ctx.lineTo(0, -r * 1.19);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r * 1.19);
    ctx.closePath();
  }
  if (shape === 'camp') {
    ctx.moveTo(-r, r * 0.86);
    ctx.lineTo(0, -r * 1.04);
    ctx.lineTo(r, r * 0.86);
    ctx.closePath();
  }
  if (shape === 'wind') {
    ctx.moveTo(0, -r);
    ctx.lineTo(-r, r * 0.73);
    ctx.lineTo(0, r * 0.291);
    ctx.lineTo(r, r * 0.73);
    ctx.closePath();
  }
  if (shape === 'herd') {
    ctx.moveTo(-r, -r);
    ctx.quadraticCurveTo(-r * 0.99, r * 0.011, 0, -0.59 * r);
    ctx.quadraticCurveTo(r * 0.89, r * 0.009, r, -r);
    ctx.lineTo(r * 0.951, 0);
    ctx.lineTo(r * 0.664, 0.167 * r);
    ctx.lineTo(r * 0.451, 0.791 * r);
    ctx.lineTo(-0.452 * r, 0.791 * r);
    ctx.lineTo(-0.663 * r, 0.167 * r);
    ctx.lineTo(-r * 0.952, 0);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  if (label) {
    ctx.font = '700 21px Golos';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#102431';
    ctx.lineWidth = 6;
    ctx.fillStyle = '#fff3d5';
    let y = (below ? 1 : -1) * (r + 15);
    ctx.strokeText(label, 0, y);
    ctx.fillText(label, 0, y);
  }
  ctx.restore();
}
function chartFrame(gui, big) {
  const size = big ? (FIELD * 2) / (gui.zoom || 1) : 82;
  const c = big ? gui.chartCenter || { x: 0, z: 0 } : game.p;
  const edge = big ? FIELD - size * 0.5 : FIELD;
  return { x: clamp(c.x, -edge, edge), z: clamp(c.z, -edge, edge), size };
}
function drawMap(big) {
  if (inside) return localAtlas(inside, big);
  const el = $(big ? 'atlas' : 'radar'),
    ctx = el.getContext('2d'),
    w = el.width,
    mid = w * 0.5,
    g = game,
    s = g.s,
    p = g.p,
    frame = chartFrame(ui, big),
    k = w / frame.size;
  const xy = (q) => [mid + (q.x - frame.x) * k, mid + (q.z - frame.z) * k];
  const show = (q, r, shape, c, label = '', below = false) =>
    mapSymbol(ctx, ...xy(q), r, shape, c, big ? label : '', below);
  ctx.fillStyle = '#162934';
  ctx.fillRect(0, 0, w, w);
  ctx.drawImage(
    ui.map,
    mid - (FIELD + frame.x) * k,
    mid - (FIELD + frame.z) * k,
    FIELD * 2 * k,
    FIELD * 2 * k
  );
  if (big) {
    ctx.lineWidth = 1.34;
    ctx.strokeStyle = '#d4edd31d';
    for (let i = -160; i <= 160; i += 32) {
      const [x, y] = xy({ x: i, z: i });
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, w);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffefa499';
    ctx.lineWidth = 3;
    ctx.strokeRect(11, 11, w - 22, w - 22);
  }
  const detail = !big || ui.zoom > 1,
    overall = big && !detail;
  if (s.nightRide) {
    const a = s.nightRide;
    for (const [j, i] of a.route.entries())
      show(
        passFires[i],
        j === a.index ? 10 : 6,
        'camp',
        j < a.index ? '#ce8542' : j === a.index ? '#ffdc7e' : '#b7b2a1',
        big ? String(j + 1) : ''
      );
  }
  if (s.race) {
    const course = g.tales.course();
    ctx.strokeStyle = '#fff06b';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    for (const v of course.race.path) ctx.lineTo(...xy(v));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    for (const v of course.race.path) show(v, 4, 'dot', '#fffec7');
  }
  if (detail) {
    for (const d of world.doors) if (d.kind !== 'dungeon') show(d, big ? 5 : 2.71, 'dot', '#fce9bd');
    for (const d of world.shops) show(d, big ? 8 : 5, 'diamond', '#e8b6ff');
    for (const n of s.entities)
      if (n.hp > 0 && (n.type !== 'warden' || !big))
        show(n, n.boss ? 8 : 3.7, 'dot', g.hostile(n) ? '#ff634d' : '#a9ff7c');
  }
  if (detail)
    for (let i = 0; i < 4; i++) {
      const q = g.people.local(i);
      if (q) show(q, 5, 'dot', '#87ffd0');
    }
  if (detail)
    for (const v of s.calves) if (!v.home) show(v, big ? 7 : 4, 'herd', v.rescued ? '#95ffd0' : '#ff9abb');
  for (const q of g.tales.fires) show(q, big ? 9 : 5, 'camp', '#ff8e39');
  for (const v of world.marks.springs) show(v, big ? 11 : 6, 'wind', '#90fff8', detail ? 'Поток' : '');
  for (const v of pens) show(v, big ? 11 : 7, 'pen', '#ffeed1', detail ? v.title : '', v.z > 0);
  if (g.saga?.run) {
    ctx.save();
    ctx.beginPath();
    for (const q of g.saga.path.points) ctx.lineTo(...xy(q));
    ctx.lineWidth = big ? 5 : 3;
    ctx.strokeStyle = '#ffe8a0';
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.restore();
    for (const n of s.entities) if (n.raider && !n.dead) show(n, 6, 'diamond', '#ff6648');
  }
  const outpost = g.stockade?.marker();
  if (outpost) show(outpost, big ? 12 : 6, 'diamond', '#ff9872', detail ? outpost.name : '');
  for (const v of g.caravans.live) {
    if (detail) for (const q of v.cows) show(q, 2.408, 'dot', v.owned ? '#8dfdef' : '#ffc955');
    show(
      v,
      big ? 11 : 7,
      'herd',
      v.owned ? '#78fff0' : v.looted ? '#b49b82' : '#ffbe3f',
      detail && ui.zoom >= 3 ? cowName(v) : ''
    );
  }
  if (big)
    for (const [i, f] of factions.entries()) {
      show(f, 13, 'diamond', s.conquered.includes(i) ? factions[p.f].color : f.color, f.home, i >= 2);
    }
  for (const d of g.tales.portals)
    show(d, big ? 15 : 8, 'diamond', s.fragments & (1 << d.theme) ? '#b6cfbd' : d.gem, d.name, d.theme === 1);
  show(chimeHill, big ? 16 : 8, 'diamond', '#fff4aa', 'Звонница', true);
  if (detail) for (const v of g.tales.stones) if (v.p.visible) show(v, 4, 'diamond', '#9efffe');
  const q = g.focus || g.objective().where;
  if (q) {
    const [x, y] = xy(q);
    ctx.strokeStyle = '#ffeb90';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, big ? 20 : 12.5, 0, TAU);
    ctx.stroke();
  }
  const [x, y] = xy(p);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(PI - s.yaw);
  ctx.fillStyle = '#fffefa';
  ctx.strokeStyle = '#0b2434';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(10, 12);
  ctx.lineTo(0, 7);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = '700 ' + (big ? 23 : 17) + 'px Golos';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#0d2531';
  ctx.lineWidth = 5;
  ctx.strokeText('С', mid, big ? 39 : 23);
  ctx.fillStyle = '#fffdea';
  ctx.fillText('С', mid, big ? 39 : 23);
}
function pinpoint(e) {
  const el = $('atlas'),
    box = el.getBoundingClientRect(),
    frame = chartFrame(ui, true);
  return {
    x: clamp(frame.x + ((e.clientX - box.left) / box.width - 0.5) * frame.size, -EDGE, EDGE),
    z: clamp(frame.z + ((e.clientY - box.top) / box.height - 0.5) * frame.size, -EDGE, EDGE),
  };
}
function pinCaption(q) {
  if (!q) return '';
  if (q.title) return q.title;
  if (q.name) return q.name;
  if (q.cows) return cowName(q) + ' · ' + herdGoods[q.id];
  if (q.species != null) return beastLabel(q);
  if (q.vane) return 'Восходящий поток';
  return 'Моя метка';
}
function placePin(q) {
  game.focus = q;

  if (q) game.faceGoal();
  ui.close();
  ui.notify(q ? pinCaption(q) + ' · ' + Math.round(dist(game.p, q)) + ' м' : 'Метка снята');
}
function bindChart() {
  if (inside) return;
  const el = $('atlas');
  let ptr = null;
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    const f = chartFrame(ui, true);
    ptr = { x: e.clientX, y: e.clientY, cx: f.x, cz: f.z, size: f.size, dragging: false };
  };
  el.onpointermove = (e) => {
    if (!ptr) return;
    const x = e.clientX - ptr.x,
      y = e.clientY - ptr.y;
    if (Math.hypot(x, y) > 5) ptr.dragging = true;
    if (!ptr.dragging) return;
    ui.chartCenter = {
      x: ptr.cx - (x * ptr.size) / el.clientWidth,
      z: ptr.cz - (y * ptr.size) / el.clientHeight,
    };
    drawMap(true);
  };
  el.onpointercancel = () => {
    ptr = null;
  };
  el.onpointerup = (e) => {
    if (!ptr || ptr.dragging) {
      ptr = null;
      return;
    }
    ptr = null;
    const q = pinpoint(e);
    const targets = [
      ...game.caravans.live,
      ...game.s.calves.filter((v) => !v.home),
      ...game.tales.mapPins,
      ...game.people.locals,
      ...world.doors,
      ...pens,
      chimeHill,
      ...world.shops,
      ...factions,
    ];
    const a = targets.sort((a, b) => dist(q, a) - dist(q, b))[0];
    placePin(dist(q, a) < 8 / ui.zoom ? a : q);
  };
  el.onwheel = (e) => {
    e.preventDefault();
    const q = pinpoint(e),
      k = ui.zoom;
    ui.zoom = clamp(k * (e.deltaY < 0 ? 1.3 : 0.769), 1, 4);
    const f = chartFrame({ zoom: k, chartCenter: ui.chartCenter }, true);
    ui.chartCenter = { x: q.x + ((f.x - q.x) * k) / ui.zoom, z: q.z + ((f.z - q.z) * k) / ui.zoom };
    drawMap(true);
  };
}
