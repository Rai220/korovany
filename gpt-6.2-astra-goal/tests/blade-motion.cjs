'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = async function bladeMotion(browser, url) {
  const page = await browser.newPage({viewport: {width: 1120, height: 700}});
  const errors = [];
  const baseline = Boolean(process.env.BLADE_BASELINE);
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  async function photo(name) {
    if (!process.env.SHOTS) return;
    await fs.mkdir(process.env.SHOTS, {recursive: true});
    await page.screenshot({path: path.join(process.env.SHOTS, 'sword-' + name + '.png')});
  }
  try {
    await page.goto(url);
    await page.locator('#factions button').nth(1).click();
    await page.click('#begin:enabled');
    await page.waitForFunction(() => active && world.renderer.info.render.frame > 0 && $('entry-loading').hidden);
    await page.evaluate(() => {
      cancelAnimationFrame(frame);
      window.requestAnimationFrame = () => 0;
      closeModal(); scoreStop(); realmVoice.stop(); keys.clear();
      prefs.camera = 'first';
      // This drill starts on a grazing ground after the player has seen its story scene.
      game.horseRange ||= newHorseRange(game);
      Object.assign(game.horseRange,{witnessed:true,flight:null,cooldown:999});
      game.story.started = game.story.shieldTip = true;
      window.duel = () => {
        swing = 0;
        Object.assign(game, {x:-21,z:-50,yaw:0,pitch:-.045,weapon:'sword',stamina:100,health:100,air:0,bleed:0,blockTime:0,actors:[]});
        window.guard = actor('guard','hostile',game.x, game.z-2,'patrol');
        guard.angle = 0; guard.lookYaw = 0; guard.cd = 20;
        fieldMind(guard).ready = 20;
        world.display(game,gameTime,0,0,null);
      };
      window.tickDuel = (count) => {
        for (let i=0;i<count;i++) {
          gameTime += 1/120;
          step(1/120);
          const mesh=world.actors.get(guard.id);
          if (mesh) animateCastActor(mesh,guard,gameTime,false);
        }
        world.display(game,gameTime,swing,0,null);
        return {
          hp:guard.hp,player:game.health,phase:1-swing,
          grip:world.weapon.position.toArray(),
          edge:new THREE.Vector3(0,1,0).applyQuaternion(world.weapon.quaternion).toArray(),
          shoulder:world.rightArm.shoulder.toArray(),
          impact: activeSword?.impact && [activeSword.impact.kind,activeSword.impact.phase,activeSword.impact.point.toArray()],
          position: [game.x,game.z,game.air,guard.x,guard.z],
        };
      };
      duel();
    });
    const plays = [];
    for (const [index, key] of ['f','f','g'].entries()) {
      await page.evaluate(() => {duel(); guard.stagger=.95;});
      await page.keyboard.press(key);
      const start=await page.evaluate(()=>tickDuel(0));
      const capture=await page.evaluate(() => typeof activeSword === 'object' && activeSword
        ? {type:activeSword.name,duration:activeSword.duration,contact:activeSword.contact} : null);
      const duration=capture?.duration ?? (key==='g'?.74:.5);
      const contact=capture?.contact ?? .5;
      const steps=progress=>Math.round(progress*duration*120);
      let previous=0;
      const phases=[];
      for(const [label,position] of [['draw',contact*.58],['before',contact-.035],['contact',contact+.045],['follow',contact+(1-contact)*.40],['rest',1]]) {
        const now=steps(position);
        const sample=await page.evaluate(n=>tickDuel(n),now-previous);
        previous=now;
        phases.push(sample);
        if (index!==1 && ['draw','contact','follow'].includes(label)) await photo((key==='g'?'heavy':'cut')+'-'+label);
      }
      if(!baseline) {
        assert.equal(start.hp,58,'The target must stay unharmed until the blade arrives.');
        assert.equal(phases[1].hp,58);
        assert(phases[2].hp<58,'The strike must land during the contact interval: '+JSON.stringify({capture,phases}));
        assert.equal(phases[4].hp,phases[2].hp,'At most one hit per swing.');
        const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,a.reduce((n,x,i)=>n+x*b[i],0))));
        assert(angle(phases[0].edge,phases[2].edge)>.55,'Visible angle change from draw to contact.');
      }
      plays.push({capture,phases});
    }
    if(!baseline) {
      assert.deepEqual(plays.map(p=>p.capture.type),['cut','returnCut','heavy']);
      await page.evaluate(()=>{duel();guard.stagger=1;});
      await page.keyboard.press('f');
      assert.equal(await page.evaluate(()=>{tickDuel(13);game.yaw=Math.PI;return tickDuel(39).hp;}),58,
        'A target outside the arc at contact must escape the swing.');
    }
    await page.evaluate(() => {
      duel();
      const m=fieldMind(guard);
      Object.assign(m,{target:0,mode:'attack',attack:'heavy',aim:0});
      guard.angle=0;guard.windDuration=guard.windup=.8;
      window.snapshotGuard = () => {
        const mesh=world.actors.get(guard.id);mesh.updateMatrixWorld(true);
        const pos=(name)=>mesh.worldToLocal(mesh.userData.skeleton.getBoneByName(name).getWorldPosition(new THREE.Vector3())).toArray();
        const blade=mesh.getObjectByName('blade');
        const point=i=>{const v=new THREE.Vector3().fromBufferAttribute(blade.geometry.attributes.position,i);return mesh.worldToLocal(blade.localToWorld(blade.applyBoneTransform(i,v)));};
        const tip=point(20),base=point(0);
        return {shoulder:pos('upperarm_r'),elbow:pos('lowerarm_r'),wrist:pos('hand_r'),tip:tip.toArray(),
          direction:tip.clone().sub(base).normalize().toArray(),health:game.health,serial:guard.strikeSerial||0};
      };
    });
    const guardPoses=[];
    for(const [label,ticks] of [['draw',46],['contact',51],['follow',24]]) {
      const sample=await page.evaluate(n=>{tickDuel(n);return snapshotGuard();},ticks);
      guardPoses.push(sample);
      await photo('guard-'+label);
    }
    if(!baseline) {
      const [draw,impact,follow]=guardPoses;
      assert.equal(draw.serial,0);assert.equal(impact.serial,1);
      assert(draw.health>impact.health);
      assert(draw.wrist[1]>follow.wrist[1]+.18,'The hand and blade should descend through the heavy cut.');
      assert(draw.direction[2] < impact.direction[2]-.45,'The measured blade must swing forward.');
      assert(Math.hypot(...draw.shoulder.map((v,i)=>v-impact.shoulder[i]))>.06,'The torso should carry the arm into contact.');
      assert.deepEqual(errors,[]);
    }
    console.log('Sword performances',JSON.stringify({takes:plays.map(p=>p.capture),guardPoses}));
  } finally {await page.close();}
};
