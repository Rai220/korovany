'use strict';
// Embroidered in UV space on the simulated wool. Red records the ordinary
// travelling hem, green the dragon and blue the three stones in the clasp.
function riderBrocade() {
  const c = canvas(512, 1024),
    ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 512, 1024);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const stroke = (d, w = 4, fill = false) => {
    ctx.lineWidth = w;
    const p = new Path2D(d);
    if (fill) ctx.fill(p);
    else ctx.stroke(p);
  };
  const dye = (color) => (ctx.strokeStyle = ctx.fillStyle = color);
  const diamond = (x, y, u, v, fill = false, w = 3) => {
    stroke(
      'M' + x + ',' + (y - v) + 'l' + u + ',' + v + ' -' + u + ',' + v + ' -' + u + ',-' + v + 'Z',
      w,
      fill
    );
  };
  dye('#e10000');
  // A double turn of brier and hand-stitched corner knots.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(256, 0);
    ctx.scale(side, 1);
    stroke('M217 72L217 899Q218 941 173 942H0', 3.57);
    stroke('M205 92V870Q207 929 160 929H0', 2);
    for (let j = 0; j < 19; j++) {
      const y = j * 39 + 167;
      diamond(211, y, 6.37, 14, false, 2);
      if (j % 3 === 0) diamond(211, y, 3.71, 7.18, true);
    }
    stroke('M216 798C209 866 117 856 158 919C183 955 222 924 198 897C178 873 155 912 180 912');
    stroke('M199 827C144 817 146 872 103 867Q69 862 85 841Q93 833 102 842');
    stroke('M.5 919C26 859 76 914 132 869C117 902 134 920 160 929');
    for (let j = 0; j < 7; j++) {
      ctx.save();
      ctx.translate(17 + j * 16, 912 - 13 * cos(j * 0.69));
      ctx.rotate(0.59 - j * 0.113);
      stroke('M0 1Q-12 -11 0 -21Q13 -9 0 1Z', 2, true);
      ctx.restore();
    }
    ctx.restore();
  }
  for (let j = -4; j <= 4; j++) diamond(256 + j * 28, 936, 9, 4, true);
  stroke('M256 883C239 824 200 826 166 765Q158 795 213 852L256 883Z', 2, true);
  stroke('M256 883C273 824 312 826 346 765Q354 795 299 852L256 883Z', 2, true);
  diamond(256, 818, 21, 61, false, 4);
  diamond(256, 811, 8, 35, true);
  // A protective knot carried before the hunt.
  dye('#980000');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(256, 0);
    ctx.scale(side, 1);
    stroke('M0 753C38 689 63 619 127 590Q97 667 39 715L0 753', 2.7);
    stroke('M8 701C83 664 131 650 151 557Q113 582 61 578', 3.1);
    stroke('M7 675Q59 629 82 594Q23 598 7 675', 4.1);
    ctx.restore();
  }
  // After the hunt an open-winged drake curls round the three notes.
  dye('#00ff00');
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(256, 0);
    ctx.scale(side, 1);
    stroke('M28 563Q60 450 107 384L190 326L148 394L179 398Q129 446 158 528Q89 496 61 542L28 563Z', 4.18);
    stroke('M34 549L120 397L186 330L108 379L60 449L34 549', 1, true);
    stroke('M96 407Q71 447 90 467L110 416L92 489L73 489Z', 2.5, true);
    stroke('M36 558C79 529 100 482 123 396Q125 459 144 505Q98 464 36 558', 2.4);
    stroke('M70 559Q104 504 159 544L130 549L140 561Q97 537 70 559Z', 2, true);
    for (let j = 0; j < 6; j++) {
      ctx.save();
      ctx.translate(142 - j * 18, 570 + j * 21);
      ctx.rotate(0.6);
      stroke('M0 0C18 -16 30 -9 37 -21Q32 2 0 0', 2, true);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(256, 0);
  stroke(
    'M-1 748C52 657 26 588 -21 548Q-70 508 -16 447L-43 425L-101 441L-74 402L-49 393L-11 354L34 333L9 381L79 339L69 388L36 443L53 447L18 471L33 476L4 508C86 569 99 682 0 746Z',
    5.51
  );
  stroke('M-93 433L-46 397L-11 366L46 353L3 395L50 380L6 434L-44 420Z', 2, true);
  dye('#000000');
  stroke('M-49 400L-13 382L-32 406Z', 1, true);
  dye('#00d900');
  stroke('M3 427Q-50 481 -21 506C-11 454 19 445 53 397');
  stroke('M-32 527Q29 479 21 519L66 587L45 653Q51 587 -32 527Z', 2.73);
  stroke('M-55 446L-110 473L-49 468L-28 452L-85 467', 2, true);
  ctx.restore();
  for (let j = 0; j < 3; j++) {
    dye('#cc0000');
    diamond(256, 553 + j * 52, 22, 29, false, 4.5);
    dye('#0000ff');
    diamond(256, 553 + j * 52, 14, 19, true);
  }
  const image = new T.CanvasTexture(c);
  image.flipY = false;
  image.anisotropy = 2;
  return image;
}
