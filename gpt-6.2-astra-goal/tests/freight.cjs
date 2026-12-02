'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const dir = path.resolve(__dirname, '..');

function checkSolver() {
  const realm = { obstacleCells: new Map(), cellKey: (x, z) => x * 300 + z };
  const ctx = vm.createContext({
    console,
    performance,
    realm,
    atob,
    THREE: require(path.join(dir, 'vendor/three.min.js')),
    notify: () => {},
    checkpoint: () => {},
    resonantFoley: () => {},
    bodyRadius: () => 0.37,
    distance: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    FreightView: class {
      constructor() {
        this.group = {};
      }
      item() {
        return {};
      }
      sync() {}
    },
  });
  function src(f) {
    vm.runInContext(readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  for (const name of [
    'vendor/cannon-es.min.js',
    'assets/environment/surveys.js',
    'world.js',
    'landscape.js',
    'freight.js',
  ])
    src(name);
  const report = vm.runInContext(
    `(()=>{
    const p={x:-9.45,z:-53.35,air:0,yaw:0,pitch:0,vy:0,coins:17,story:{entries:[]}};
    const sim=new FreightWorld(p,realm), yard=sim.yards.get('crossing');
    const tick=n=>{for(let i=0;i<n;i++)sim.tick(1/60)};
    tick(150);
    const pile=yard.goods.filter(i=>i.spec.shape==='salt');
    const stackHeight=pile[1].body.position.y-pile[0].body.position.y;
    const g0=walkingSurface(pile[0].body.position.x,pile[0].body.position.z);
    const support=sim.footrest({...p,x:pile[0].body.position.x,z:pile[0].body.position.z,air:.95,vy:-1},1.3);
    const landed=[];
    for (const targetX of [-12.49,-11.51]) {
      p.x=-9.45;p.z=-53.35;
      const it=sim.option(p);
      if(!it?.pick || it.pick.spec.shape!=='salt') throw Error('No salt crate in reach');
      sim.use(it);tick(58);
      const from=[p.x,p.z], startY=it.pick.body.position.y;
      for(let j=1;j<=110;j++){
        const u=j/110;p.x=from[0]+(targetX-from[0])*u;p.z=from[1]+(-55.0-from[1])*u;tick(1);
      }
      tick(45); sim.use(sim.option(p));
      if (!sim.placing) throw Error('Hands did not lower the load onto the deck');
      tick(150);
      landed.push([it.pick.body.position.x,it.pick.body.position.y,it.pick.body.position.z,startY,yard.load]);
    }
    const barrel=yard.goods.find(i=>i.spec.shape==='cask'), bp=barrel.body.position.clone();
    p.x=bp.x;p.z=bp.z+1.28;p.yaw=0;
    const struck=sim.strike(p,true,null);tick(50);
    const drift=bp.distanceTo(barrel.body.position), turn=1-Math.abs(barrel.body.quaternion.w);
    const parcel=yard.goods.find(i=>i.spec.shape==='parcel'), pp=parcel.body.position.clone();
    const arrow=sim.arrowHit({x:pp.x,y:pp.y,z:pp.z,dx:10,dy:1,dz:-35});
    const arrowSpeed=parcel.body.velocity.length();
    p.x=pp.x;p.z=pp.z+1.25;p.yaw=0;
    sim.use({pick:parcel});
    const heldSave=JSON.parse(JSON.stringify(p)), carryAgain=new FreightWorld(heldSave,realm);
    const heldReload=carryAgain.held?.key===parcel.key && carryAgain.sim.constraints.length===1;
    carryAgain.release(true);sim.release(false);
    const solidPedestrian=(inPath)=>{
      const person={...p,x:-21,z:-51,freight:null,actors:[]};
      const model=new FreightWorld(person,realm), b=model.yards.get('crossing').goods[3].body;
      const lineX=person.x,lineZ=person.z;
      if(!inPath)person.x+=6;
      b.position.set(lineX,walkingSurface(lineX,lineZ)+.9,lineZ+1.6);b.velocity.set(0,1,-6.7);b.wakeUp();model.snapPose(b);
      for(let i=0;i<40;i++)model.tick(1/60);return b.position.z-lineZ;
    };
    const stopsAtPerson=solidPedestrian(true),passesEmptySpace=solidPedestrian(false);
    const walker={...p,x:-25,z:-52,air:0,freight:null,actors:[]};
    const edges=new FreightWorld(walker,realm), turned=edges.yards.get('crossing').goods[0].body;
    turned.position.set(-21,walkingSurface(-21,-52)+.3,-52);
    turned.quaternion.setFromEuler(0,Math.PI/4,0);
    edges.snapPose(turned);edges.reindex();
    const cornerOpen=!edges.blocking(-20.49,-51.49,.37,walker);
    walker.x=-21;
    const bootInside=!!edges.blocking(-21,-52,.37,walker);
    const canStepOut=!edges.blocking(-20.91,-52,.37,walker);
    const saved=JSON.parse(JSON.stringify(p)), restored=new FreightWorld(saved,realm);
    for(let i=0;i<100;i++) restored.tick(1/60);
    const afterCoins=saved.coins, forest=restored.yards.get('forest'), forestWeights=[];
    const walkForest=n=>{for(let i=0;i<n;i++)restored.tick(1/60)};
    for (const side of [-.5,.5]) {
      Object.assign(saved,{x:forest.x+2.55,z:forest.z+2.64,yaw:0,pitch:0,vy:0,air:0});
      const pick=restored.option(saved);
      if(pick?.pick?.spec.shape!=='salt') throw Error('No salt cargo at the forest yard');
      restored.use(pick);walkForest(45);
      const x=saved.x,z=saved.z;
      for(let i=1;i<=90;i++){
        saved.x=x+(forest.x+side-x)*i/90;saved.z=z+(forest.z+1-z)*i/90;walkForest(1);
      }
      walkForest(45);restored.use(restored.option(saved));walkForest(125);
      forestWeights.push(forest.load);
    }
    return {stackHeight,lower:pile[0].body.position.y,g0,support,landed,
      mass:yard.load,paid:yard.state.paid,coins:p.coins,journal:p.story.entries.length,
      struck,drift,turn,arrow,arrowSpeed,heldReload,stopsAtPerson,passesEmptySpace,reloaded:restored.loadAt('crossing'),afterCoins,
      cornerOpen,bootInside,canStepOut,
      forestWeights,forestCoins:saved.coins,
      files:saved.freight.goods['crossing/cask'].length};
  })()`,
    ctx,
  );
  assert(report.stackHeight > 0.54 && report.stackHeight < 0.63, JSON.stringify(report));
  assert(report.support > 1.03 && report.support < 1.24, JSON.stringify(report));
  assert.equal(report.landed[0][4], 12, JSON.stringify(report));
  assert.equal(report.mass, 24, JSON.stringify(report));
  assert.equal(report.paid, true);
  assert.equal(report.coins, 35);
  assert.equal(report.journal, 1);
  assert(report.struck && report.drift > 0.36 && report.turn > 0.01, JSON.stringify(report));
  assert(report.arrow && report.arrowSpeed > 0.4 && report.heldReload, JSON.stringify(report));
  assert(report.stopsAtPerson > 0.32 && report.passesEmptySpace < -0.75, JSON.stringify(report));
  assert(report.cornerOpen && report.bootInside && report.canStepOut, JSON.stringify(report));
  assert.equal(report.reloaded, 24);
  assert.equal(report.afterCoins, 35);
  assert.equal(report.forestWeights.join(','), '12,24');
  assert.equal(report.forestCoins, 53);
  assert.equal(report.files, 14);
  console.log(
    'PASS Cannon step, stacked contact, walkable top, constrained carry, 24 kg scales, impact and save',
    JSON.stringify(report),
  );
}

async function checkFreight(
  browser,
  url = process.env.GAME_URL || pathToFileURL(path.join(dir, 'index.html')).href,
) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 620 } });
  const errors = [];
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('Freight page error', e.message);
  });
  try {
    if (process.env.QA_LIGHT)
      await page.addInitScript(() => {
        localStorage.setItem(
          'korovany.goal.preferences',
          JSON.stringify({ quality: 'light', camera: 'first' }),
        );
      });
    await page.goto(url);
    await page.locator('#relay-entry:enabled').evaluate((button) => button.click());
    await page.waitForFunction(() => active && game.relay?.staffed && !!world?.renderer.info.render.frame && !!freight, null, {
      timeout: 120000,
    });
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal();
      keys.clear();
      game.story.started = true;
      game.horseRange = newHorseRange(game);
      game.horseRange.witnessed = true;
      game.horseRange.cooldown = 999;
      const dst = freight.yards.get('crossing');
      Object.assign(game, { x: dst.x + 2.55, z: dst.z + 2.64, air: 0, vy: 0, yaw: 0, pitch: 0 });
      window.weighAim = (p, y) => {
        const dx = wrapped(p.x - game.x),
          dz = wrapped(p.z - game.z);
        game.yaw = Math.atan2(-dx, -dz);
        game.pitch = Math.atan2(y - freightEye(game), Math.hypot(dx, dz));
      };
      window.weighFrames = (n) => {
        for (let k = 0; k < n; k++) {
          gameTime += 1 / 60;
          step(1 / 60);
        }
        drawHud();
      };
      window.weighEvidence = () => {
        const y = freight.yards.get('crossing'), item = window.carriedCase, b = item.body;
        const scalar = n => Math.round(n * 1000) / 1000;
        const xyz = v => v.toArray().map(scalar);
        const name = body => body === y.deck ? 'plate' : body === freight.floor ? 'ground' :
          freight.items.find(i => i.body === body)?.key ||
          [...freight.pedestrians].find(([,proxy]) => proxy === body)?.[0]?.name ||
          (body === freight.wagonBody ? 'wagon' : 'obstacle ' + xyz(body.position));
        const contacts = freight.sim.contacts.filter(c => c.bi === b || c.bj === b)
          .map(c => name(c.bi === b ? c.bj : c.bi));
        return {key:item.key, player:[game.x,game.z,game.air].map(scalar), crate:xyz(b.position),
          velocity:xyz(b.velocity), angular:xyz(b.angularVelocity), bottom:scalar(b.aabb.lowerBound.y),
          deck:scalar(y.h + .105), hand:xyz(freight.handBody.position), held:freight.held?.key||null,
          placing:!!freight.placing, reticle:interactable()?.label, contacts:[...new Set(contacts)],
          open:$('dialog').open ? $('dialog').textContent.slice(0,125):false, hp:game.health, load:y.load,
          ground:scalar(walkingSurface(b.position.x,b.position.z)),
          nearbyWalls:world.obstacles.filter(([l,r,t,u])=>l<y.x+1.6 && r>y.x-1.6 && t<y.z+1.4 && u>y.z-1.4)};
      };
      window.weighWalk = (x, z, faceRoute=false) => {
        // Move using the player's walking controls, keeping the boxes in front.
        for (let j = 0; j < 320; j++) {
          const dx = x - game.x,
            dz = z - game.z;
          if (Math.abs(dx) < 0.08 && Math.abs(dz) < 0.08) break;
          keys.clear();
          if (Math.hypot(dx, dz) < 0.68) keys.add('KeyX');
          if(faceRoute) {
            game.yaw=Math.atan2(-dx,-dz);
            keys.add('KeyW');
          } else keys.add(Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 'KeyA' : 'KeyD') : dz < 0 ? 'KeyW' : 'KeyS');
          weighFrames(1);
        }
        keys.clear();
        weighFrames(42);
        if (Math.hypot(x - game.x, z - game.z) > 0.25) {
          const people = game.actors.filter(a => a.hp > 0 && distance(game,a) < 2)
            .map(a => [a.relayId || a.tag,a.x,a.z]);
          const cargo = freight.blocking(x,z,bodyRadius(game),game)?.key;
          throw Error('Footpath blocked ' + JSON.stringify({from:[game.x,game.z],to:[x,z],people,cargo}));
        }
      };
      window.weighApproach = item => {
        const p = item.body.position;
        const lineFree = (from,to) => {
          const delta = distance(from,to);
          const n = Math.ceil(delta/.17);
          for(let i=1;i<=n;i++) if(!livingFree(from.x+(to.x-from.x)*i/n,from.z+(to.z-from.z)*i/n,bodyRadius(game),game)) return false;
          return true;
        };
        const ring = (center,distances) => [...Array(16)].flatMap((_,i)=>distances.map(r=>({
          x:center.x+Math.sin(i*Math.PI/8)*r, z:center.z+Math.cos(i*Math.PI/8)*r
        })));
        const from={x:game.x,z:game.z}, origin=ring(p,[1.24,1.65,1.98,2.31]);
        origin.unshift({x:game.x,z:game.z});
        const candidates = origin.filter(pos=>{
          const dx=p.x-pos.x, dz=p.z-pos.z;
          const g={...game,...pos,yaw:Math.atan2(-dx,-dz)};
          g.pitch=Math.atan2(p.y-freightEye(g),Math.hypot(dx,dz));
          const hit=freight.target(g);
          return hit?.item===item && Number.isFinite(hit.ray) && livingFree(pos.x,pos.z,bodyRadius(game),game);
        }).sort((a,b)=>distance(game,a)-distance(game,b));
        let pos=candidates.find(c=>lineFree(from,c)), via=null;
        if(!pos) {
          let best=Infinity;
          for(const waypoint of ring(from,[.65,1.2,2,2.8,3.8,4.8])){
            if(!lineFree(from,waypoint))continue;
            for(const end of candidates){
              const d=distance(from,waypoint)+distance(waypoint,end);
              if(d<best && lineFree(waypoint,end)){best=d;via=waypoint;pos=end;}
            }
          }
        }
        if (!pos) throw Error('No footpath ' + JSON.stringify({item:item.key, from, cargo:p.toArray(),candidates,
          workers:game.actors.filter(a=>distance(game,a)<7).map(a=>[a.relayId||a.tag,a.x,a.z]),
          nearby:freight.items.filter(i=>distance(game,i.body.position)<7).map(i=>[i.key,i.body.position.toArray(),i.body.aabb.lowerBound.toArray(),i.body.aabb.upperBound.toArray()])}));
        game.pitch=game.yaw=0;
        if(via) weighWalk(via.x,via.z,true);
        if(distance(game,pos)>.1) weighWalk(pos.x,pos.z,true);
        weighAim(p,p.y);
      };
      weighFrames(130);
    });
    const speaker = await page.evaluate(() => {
      const g = game,
        p = relayPerson('runner');
      if (!p || p.hp <= 0) throw Error('The active yard has no messenger');
      const before = [g.x, g.z];
      // Choose a normal standing point around the live messenger and aim at his actual chest.
      for (const r of [1.4, 1.8, 2.1])
        for (let j = 0; j < 12; j++) {
          const a = (j * Math.PI) / 6;
          const x = p.x + Math.sin(a) * r,
            z = p.z + Math.cos(a) * r;
          if (!livingFree(x, z, bodyRadius(g), g)) continue;
          Object.assign(g, { x, z });
          weighAim(p, walkingSurface(p.x, p.z) + 1.36);
          if (interactable()?.relay === 'runner') {
            window.beforeRunner = before;
            return interactable().label;
          }
        }
      throw Error('Could not speak to the visible messenger');
    });
    assert.match(speaker, /Федя/);
    await page.keyboard.press('e');
    await page.locator('#dialog[open]').waitFor();
    await page.locator('#close').evaluate((button) => button.click());
    await page.evaluate(() => {
      [game.x, game.z] = beforeRunner;
      game.yaw = 0;
      game.pitch = 0;
    });
    const coins = await page.evaluate(() => game.coins);
    for (const [index, offset] of [-0.5, 0.5].entries()) {
      const selected = await page.evaluate(() => {
        const yard = freight.yards.get('crossing');
        const stack = yard.goods
          .filter((i) => i.spec.shape === 'salt' && Math.abs(i.body.position.x - (yard.x + 2.55)) < 0.55)
          .sort((a, b) => b.body.position.y - a.body.position.y);
        weighApproach(stack[0]);
        const pick = interactable();
        window.carriedCase = pick?.pick;
        return pick?.pick && Number.isFinite(pick.sight) ? pick.label : 'Прицел: ' + pick?.label;
      });
      assert.match(selected, /ящик соли/);
      await page.keyboard.press('e');
      assert.equal(
        await page.evaluate(() => {
          weighFrames(50);
          world.display(game, gameTime, 0, 0, null);
          if (
            !world.freightRig?.group.visible ||
            !world.leftArm.group.visible ||
            !world.rightArm.group.visible
          )
            throw Error('Visible hands did not take the two strops');
          return freight.held?.spec.shape;
        }),
        'salt',
      );
      const beforeDrop = await page.evaluate((offset) => {
        const y = freight.yards.get('crossing');
        game.pitch = game.yaw = 0;
        weighWalk(y.x + offset, y.z + 1.0);
        return weighEvidence();
      }, offset);
      console.log('Release intent', JSON.stringify(beforeDrop));
      assert.equal(beforeDrop.held, beforeDrop.key, JSON.stringify(beforeDrop));
      await page.keyboard.press('e');
      const trace = await page.evaluate(() => {
        const samples=[weighEvidence()];
        for (const n of [12,24,18,45,90]) {weighFrames(n);samples.push(weighEvidence());}
        return samples;
      });
      console.log('Physical release', JSON.stringify(trace));
      assert.equal(trace.at(-1).load, 12 * (index + 1), JSON.stringify(trace));
    }
    assert.deepEqual(await page.evaluate(() => [game.freight.yards.crossing.paid, game.coins]), [
      true,
      coins + 18,
    ]);
    const start = await page.evaluate(() => {
      const y = freight.yards.get('crossing'),
        parcel = y.goods.find((i) => i.spec.shape === 'parcel'), b=parcel.body;
      weighApproach(parcel);
      return [b.position.x, b.position.z];
    });
    await page.keyboard.press('e');
    assert.equal(await page.evaluate(() => freight.held?.spec.shape), 'parcel');
    await page.evaluate(() => {
      game.pitch = 0;
      weighFrames(25);
    });
    await page.keyboard.press('f');
    const tossed = await page.evaluate(() => {
      const b = freight.yards.get('crossing').goods.find((i) => i.spec.shape === 'parcel').body;
      const speed = b.velocity.length();
      weighFrames(42);
      return { released: !freight.held, speed, x: b.position.x, z: b.position.z };
    });
    assert(
      tossed.released && tossed.speed > 2 && Math.hypot(tossed.x - start[0], tossed.z - start[1]) > 0.6,
      JSON.stringify(tossed),
    );
    await page.keyboard.press('k');
    await page.reload();
    await page.locator('#resume:enabled').evaluate((button) => button.click());
    await page.waitForFunction(
      () => active && freight?.owner === game && world.renderer.info.render.frame,
      null,
      { timeout: 120000 },
    );
    assert.deepEqual(
      await page.evaluate(() => [freight.loadAt('crossing'), game.freight.yards.crossing.paid, game.coins]),
      [24, true, coins + 18],
    );
    assert.deepEqual(errors, []);
    console.log('PASS public E lift and drop, WASD carry, two sealed cases, paid contract and reload');
  } finally {
    await page.close();
  }
}

module.exports = checkFreight;
if (require.main === module) {
  if (process.argv.includes('--solver')) checkSolver();
  else
    (async () => {
      const { chromium } = require('playwright');
      const browser = await chromium.launch({
        executablePath: process.env.BROWSER_EXECUTABLE,
        args: ['--enable-unsafe-swiftshader'],
      });
      try {
        await checkFreight(browser);
      } finally {
        await browser.close();
      }
    })().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
