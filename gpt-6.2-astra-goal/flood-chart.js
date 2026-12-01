'use strict';

// Both the chart and the boat read metres from the same river survey.
const floodMarks = {
  home: { symbol: 'П', name: 'Высокий причал', short: 'Причал', cargo: 'Причал' },
  roof: { symbol: 'К', name: 'Крыша красильни', short: 'Красильня', cargo: 'Аглая' },
  loft: { symbol: 'Ч', name: 'Сенной чердак', short: 'Чердак', cargo: 'Тимофей' },
  mill: { symbol: 'М', name: 'Каменная мельница', short: 'Мельница', cargo: 'Лекарства' },
};
function drawFloodChart(canvas, boat, destination, large = false) {
  if (!canvas) return;
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height;
  if (!c) return;
  const scale = h / 174,
    across = w / (large ? 99 : 95);
  const px = (x) => w * 0.5 + x * across,
    py = (z) => h * 0.5 + (z - 1) * scale;
  const color = {
    land: '#253b39',
    bank: '#849e84',
    water: '#173642',
    foam: '#79aeb6',
    bright: '#ffdf92',
    text: '#ede6d0',
  };
  c.clearRect(0, 0, w, h);
  c.fillStyle = color.land;
  c.fillRect(0, 0, w, h);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const path = (arr, fill, stroke, width = 1) => {
    c.beginPath();
    arr.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](px(x), py(z)));
    if (fill) {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  };
  const left = [],
    right = [],
    isleL = [],
    isleR = [];
  for (let z = FloodSim.bounds.minZ; z <= FloodSim.bounds.maxZ; z += 1) {
    const b = FloodSim.banks(z);
    if (!b) continue;
    left.push([b.left, z]);
    right.push([b.right, z]);
    if (Number.isFinite(b.islandLeft) && Number.isFinite(b.islandRight)) {
      isleL.push([b.islandLeft, z]);
      isleR.push([b.islandRight, z]);
    }
  }
  // Parallel survey contours reveal the two banks without obscuring landing marks.
  for (let i = 1; i < 7; i++) {
    const edge = (points, sign) =>
      points.map(([x, z]) => [x + sign * i * (2.7 + 0.8 * Math.sin(z / 18 + i * 0.32)), z]);
    path(edge(left, -1), null, '#496052', 0.72);
    path(edge(right, 1), null, '#496052', 0.72);
  }
  path(left.concat(right.reverse()), color.water, color.bank, 1.5);
  if (isleL.length) path(isleL.concat(isleR.reverse()), color.land, color.bank, 1.2);
  // Sparse arrows show the direction of the current in each navigable branch.
  for (let z = -67; z < 71; z += 18) {
    const b = FloodSim.banks(z);
    if (!b) continue;
    const xs = Number.isFinite(b.islandLeft)
      ? [(b.left + b.islandLeft) / 2, (b.right + b.islandRight) / 2]
      : [(b.left + b.right) / 2];
    for (const x of xs) {
      const v = FloodSim.current(x, z, boat.time),
        a = Math.atan2(v.x, v.z);
      c.save();
      c.translate(px(x), py(z));
      c.rotate(-a);
      c.strokeStyle = '#60858a';
      c.lineWidth = large ? 1.3 : 1;
      c.beginPath();
      c.moveTo(0, -3);
      c.lineTo(0, 4);
      c.lineTo(-2, 1);
      c.moveTo(0, 4);
      c.lineTo(2, 1);
      c.stroke();
      c.restore();
    }
  }
  if (large)
    for (const o of FloodSim.obstacles) {
      if (!['rock', 'snag', 'log'].includes(o.kind)) continue;
      const v = typeof FloodSim.obstacleAt === 'function' ? FloodSim.obstacleAt(o, boat.time) : o;
      c.beginPath();
      c.arc(px(v.x), py(v.z), Math.max(1.5, o.r * scale * 0.44), 0, Math.PI * 2);
      c.fillStyle = '#a6aaa0';
      c.fill();
    }
  for (const site of FloodSim.sites) {
    const { id, x, z } = site,
      selected = id === destination,
      done = boat.delivered.includes(id);
    const cx = px(x),
      cy = py(z),
      r = large ? 10 : 7;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = selected ? color.bright : done ? '#7fab99' : '#294856';
    c.fill();
    c.strokeStyle = selected ? '#ffeac1' : color.text;
    c.lineWidth = selected ? 2 : 1;
    c.stroke();
    c.fillStyle = selected || done ? '#102a30' : color.text;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + (large ? 12 : 9) + 'px sans-serif';
    c.fillText(done ? '✓' : floodMarks[id].symbol, cx, cy + 0.4);
    if (large) {
      const align = x > 8 ? 'right' : 'left';
      c.textAlign = align;
      c.font = '13px sans-serif';
      c.lineWidth = 3;
      c.strokeStyle = '#203536';
      c.fillStyle = color.text;
      const xx = cx + (align === 'right' ? -1 : 1) * (r + 6);
      c.strokeText(floodMarks[id].short, xx, cy);
      c.fillText(floodMarks[id].short, xx, cy);
    }
  }
  if (large) {
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = '12px Georgia';
    c.fillStyle = '#bebfa3';
    c.fillText('С', 9, 12);
    c.beginPath();
    c.moveTo(13, 21);
    c.lineTo(13, 35);
    c.moveTo(10, 26);
    c.lineTo(13, 20);
    c.lineTo(16, 26);
    c.strokeStyle = '#bec7ab';
    c.lineWidth = 1;
    c.stroke();
  }
  c.save();
  c.translate(px(boat.x), py(boat.z));
  c.rotate(Math.atan2(across * Math.sin(boat.yaw), scale * Math.cos(boat.yaw)));
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(4.8, 5);
  c.lineTo(0, 3);
  c.lineTo(-4.8, 5);
  c.closePath();
  c.fillStyle = '#fff8e5';
  c.strokeStyle = '#111e21';
  c.lineWidth = 2.1;
  c.stroke();
  c.fill();
  c.restore();
}
