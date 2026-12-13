import * as THREE from 'three';

// Shared uniforms so every material snaps to the same virtual screen grid.
export const PS1 = {
  snap: { value: new THREE.Vector2(320, 240) },
  enabled: { value: 1 },
};

// Patch a built-in material so its vertices snap to the low-res pixel grid
// (the PS1's lack of subpixel precision is what makes geometry "wobble").
export function ps1ify(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = PS1.snap;
    shader.uniforms.uSnapOn = PS1.enabled;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uSnap;\nuniform float uSnapOn;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (uSnapOn > 0.5) {
          vec4 snapped = gl_Position;
          snapped.xyz /= snapped.w;
          snapped.xy = floor(snapped.xy * uSnap * 0.5 + 0.5) / (uSnap * 0.5);
          snapped.xyz *= snapped.w;
          gl_Position = snapped;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'ps1';
  return mat;
}

export function lambert(opts) {
  return ps1ify(new THREE.MeshLambertMaterial({ flatShading: false, ...opts }));
}

export function basic(opts) {
  return ps1ify(new THREE.MeshBasicMaterial(opts));
}

// Low-res render target + a post pass that does ordered dither and
// colour-depth reduction, then upscales with nearest-neighbour.
export class PS1Renderer {
  constructor(canvas, { mobile }) {
    // antialias only matters for the full-res figure pass; the pixel-art post
    // quad has no interior edges for MSAA to touch
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // budget in pixels rather than a fixed height, so portrait phones keep
    // enough horizontal resolution (320x240 on phones, 640x360 on desktop)
    this.budget = mobile ? 320 * 240 : 640 * 360;
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uRes: { value: new THREE.Vector2(4, 4) },
        uLevels: { value: 32 },
        uDither: { value: 1 },
        uTime: { value: 0 },
        uFlash: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uLevels;
        uniform float uDither; uniform float uTime; uniform float uFlash;
        varying vec2 vUv;
        float bayer(vec2 p){
          int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0));
          int i = x + y * 4;
          float m[16];
          m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
          m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
          for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0 - 0.5;
          return 0.0;
        }
        void main(){
          vec2 px = floor(vUv * uRes);
          vec3 c = texture2D(tDiffuse, (px + 0.5) / uRes).rgb;
          c += uFlash;
          float d = uDither > 0.5 ? bayer(px) / uLevels : 0.0;
          c = floor(c * uLevels + d * uLevels + 0.5) / uLevels;
          // soft vignette
          vec2 q = vUv - 0.5;
          c *= 1.0 - dot(q, q) * 0.9;
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat));
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.w = w;
    this.h = h;
    const lh = Math.round(Math.sqrt((this.budget * h) / w));
    const lw = Math.round((lh * w) / h);
    this.target.setSize(lw, lh);
    this.postMat.uniforms.uRes.value.set(lw, lh);
    PS1.snap.value.set(lw * 0.5, lh * 0.5); // snap at half res: visible but not seasick
  }

  degrade() {
    if (this.budget <= 200 * 150) return false;
    this.budget = Math.round(this.budget * 0.7);
    this.resize(this.w, this.h);
    return true;
  }

  // 1) the world at low res, dithered, upscaled with nearest-neighbour
  // 2) full-res depth of solid world geometry (layer 2), so occlusion is right
  // 3) the figure (layer 1) at full res with smooth shading on top
  render(scene, camera) {
    const r = this.renderer;
    r.autoClear = true;
    camera.layers.set(0);
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);

    r.autoClear = false;
    r.clearDepth();
    const bg = scene.background;
    scene.background = null;
    camera.layers.set(2);
    scene.overrideMaterial = this.depthMat;
    r.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.set(1);
    r.render(scene, camera);
    scene.background = bg;
    camera.layers.set(0);
    r.autoClear = true;
  }
}
