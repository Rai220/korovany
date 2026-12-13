'use strict';
// Key art is a separate painting. Only drifting ash moves above the painted pass.
class MenuView {
  constructor() {
    const vista = $('vista');
    this.id = 3;
    this.aim = 0;
    vista.hidden = false;
    $('scene').hidden = true;
    const r = rng(1006);
    const motes = [];
    for (let i = 0; i < 32; i++) {
      motes.push(
        '<i style="--x:' +
          floor(r() * 100) +
          'vw;--y:' +
          floor(r() * 100) +
          'vh;--d:' +
          (6 + r() * 9).toFixed(1) +
          's;--s:' +
          (1 + r() * 4).toFixed(1) +
          'px;--a:-' +
          (r() * 14).toFixed(1) +
          's"></i>'
      );
    }
    vista.innerHTML = motes.join('');
  }
  select(id) {
    this.id = id;
  }
  update() {}
  resize() {}
  dispose() {
    $('vista').hidden = true;
    $('vista').replaceChildren();
    $('scene').hidden = false;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
