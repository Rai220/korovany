'use strict';

// Use the scene depth only during a spoken close-up. Foliage beyond the speaker
// softens, while armour, eyes and hair at the focal distance retain their detail.
function drawPortraitLens(renderer, scene, camera, episode, distance) {
  if (prefs.quality === 'light' || !renderer.capabilities.isWebGL2) {
    renderer.render(scene, camera);
    return;
  }
  let lens = episode.portraitLens;
  if (!lens) {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
    });
    target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const uniforms = {
      image: { value: target.texture },
      zbuf: { value: target.depthTexture },
      pixel: { value: new THREE.Vector2() },
      clip: { value: new THREE.Vector2() },
      focal: { value: distance },
      aperture: { value: 2.4 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'varying vec2 coord; void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `
        uniform sampler2D image,zbuf;
        uniform vec2 pixel,clip;
        uniform float focal,aperture;
        varying vec2 coord;
        float depthAt(vec2 uv) {
          float z=texture2D(zbuf,uv).r;
          return clip.x*clip.y / max(0.00001,clip.y-z*(clip.y-clip.x));
        }
        void main(){
          float depth=depthAt(coord);
          vec3 color=texture2D(image,coord).rgb;
          float radius=aperture * smoothstep(.075,.93,abs(1.-focal/depth));
          if (radius>.16) {
            float sum=1.;
            for(int i=0;i<12;i++){
              float n=float(i)+.5;
              float angle=n*2.399963;
              vec2 uv=coord+vec2(cos(angle),sin(angle))*sqrt(n/12.)*radius*pixel;
              float sampleDepth=depthAt(uv);
              // Stop a sharp foreground silhouette from leaking into distant scenery.
              float weight=smoothstep(-.22,.02,(sampleDepth-depth)/max(.5,depth));
              color+=texture2D(image,uv).rgb*weight; sum+=weight;
            }
            color/=sum;
          }
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    });
    const plane = new THREE.PlaneGeometry(2, 2),
      quad = new THREE.Scene();
    quad.add(new THREE.Mesh(plane, material));
    episode.disposable.push(target.depthTexture, target, plane, material);
    lens = episode.portraitLens = {
      target,
      uniforms,
      quad,
      camera: new THREE.Camera(),
      size: new THREE.Vector2(),
    };
  }
  renderer.getDrawingBufferSize(lens.size);
  const w = lens.size.x,
    h = lens.size.y;
  if (lens.target.width !== w || lens.target.height !== h) lens.target.setSize(w, h);
  lens.uniforms.pixel.value.set(1 / w, 1 / h);
  lens.uniforms.clip.value.set(camera.near, camera.far);
  lens.uniforms.focal.value = distance;
  lens.uniforms.aperture.value = Math.min(5.8, Math.max(1.7, h * 0.0054));
  const screen = renderer.getRenderTarget();
  renderer.setRenderTarget(lens.target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(screen);
  renderer.render(lens.quad, lens.camera);
}
