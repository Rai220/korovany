'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

// Exercises the same THREE rig and materials used on both maps. Texture decoding and
// WebGL rendering are covered by the browser trials; this check evaluates mesh movement.
const context = vm.createContext({ assert, console, atob, performance });
const run = (code) => vm.runInContext(code, context);
for (const file of [
  'vendor/three.min.js',
  'assets/creatures/sargat-surfaces.js',
  'dragon-surfaces.js',
  'creatures.js',
  'dragon-anatomy.js',
  'dragon-appendages.js',
  'dragon.js',
]) {
  vm.runInContext(readFileSync(resolve(__dirname, '..', file), 'utf8'), context, { filename: file });
}
run(`
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const clamp=THREE.MathUtils.clamp, terrainFade=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const angles=a=>Math.atan2(Math.sin(a),Math.cos(a)), walkingSurface=(x,z)=>.14*x-.07*z;
const world={free:()=>true}, rig=buildSargat(), v=new THREE.Vector3();
assert.equal(rig.axial.skeleton.bones.length, 10);
assert.equal(rig.tail.length, 7);
assert.equal(rig.jaw.parent, rig.head);
const skin=rig.axial.meshes.find(m=>m.material.map && !m.material.userData.gularHeat);
const g=skin.geometry, point=g.getAttribute('position'), index=g.index;
let tail=0, shoulder=0;
for(let i=1; i<point.count; i++) {
  if(point.getZ(i)<point.getZ(tail)) tail=i;
  if(Math.abs(point.getZ(i))<Math.abs(point.getZ(shoulder))) shoulder=i;
}
const sample=(mesh,i)=>mesh.applyBoneTransform(i, v.fromBufferAttribute(mesh.geometry.attributes.position,i)).clone();
const tailRest=sample(skin,tail), shoulderRest=sample(skin,shoulder);
rig.tail[0].rotation.y=.18;
rig.g.updateMatrixWorld(true);
assert.ok(sample(skin,tail).distanceTo(tailRest)>.6,'tail skin must follow its bones');
assert.ok(sample(skin,shoulder).distanceTo(shoulderRest)<1e-4,'ribcage moved with tail');
rig.tail[0].rotation.y=0;
const cheek=rig.head.children.find(m=>m.isSkinnedMesh), cheekWeights=cheek.geometry.attributes.skinWeight;
let bottom=0,top=0;
for(let i=0; i<cheekWeights.count; i++) {
  if(cheekWeights.getY(i)===1) bottom=i;
  if(cheekWeights.getX(i)===1) top=i;
}
const upperRest=sample(cheek,top),lowerRest=sample(cheek,bottom);
rig.jaw.rotation.x=.51; rig.g.updateMatrixWorld(true);
assert.ok(sample(cheek,top).distanceTo(upperRest)<1e-4,'maxilla detached on bite');
assert.ok(sample(cheek,bottom).distanceTo(lowerRest)>.1,'commissure detached from mandible');
for(const mode of ['perch','recover','bite','flame','orbit','takeoff','dead']) {
  const d={mode, span:1, left:.3, hp:mode==='dead'?0:1, fall:mode==='dead'?1:0,
    lift:mode==='orbit'?4:0, anim:1.9, x:2, z:4, aim:.91, yaw:.75 };
  const tilt=dragonGroundTilt(d),grounded=1-clamp(d.lift,0,1);
  rig.g.position.set(d.x,walkingSurface(d.x,d.z)+d.lift,d.z);
  rig.g.rotation.set(tilt.pitch*grounded,d.yaw,tilt.roll*grounded,'YXZ');
  poseSargat(rig,d,1);
  rig.g.updateMatrixWorld(true);
  rig.g.traverse(m=>{
    if(!m.isMesh)return;
    const attr=m.geometry.attributes, p=attr.position;
    for(let i=0; i<p.count; i++){
      if(m.isSkinnedMesh){
        const w=attr.skinWeight;
        assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5,'unweighted vertex');
        sample(m,i);
      }else v.fromBufferAttribute(p,i);
      assert.ok(Number.isFinite(v.lengthSq()),'invalid vertex during '+mode);
    }
  });
  if(mode==='flame'){
    const fire=dragonFirePath(d),mouth=rig.head.localToWorld(dragonMouthTip.clone());
    assert.ok(mouth.distanceTo(v.set(fire.x,fire.y,fire.z))<.001,'fire must leave the posed mouth');
  }else if(mode==='perch'||mode==='recover'){
    assert.equal(rig.m.vent.emissiveIntensity,0,'resting belly must not glow');
  }
}
console.log('Sargat anatomy passed: continuous tail, jaw hinge, seven combat poses and fire origin.');
`);
