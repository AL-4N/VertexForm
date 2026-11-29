/**
 * light-stage.js — what turns the hero's figure into a lit 3D set
 * (figure-gl.js with { stage: true }):
 *
 *   reflection  the figure mirrored in a glossy floor, faint (a second
 *               GlowStick fed the pose upside down).
 *   cone        a cone of light from above onto the figure, brightest where
 *               you look straight through it, in the figure's live colour.
 *   dust        motes drifting up through the light, only near the figure.
 *   Bloom       the whole render glows: the figure's light spills softly
 *               into the dark around it (two blurred levels added back).
 *
 * All additive, on a transparent canvas, so it lights the page under it.
 * Pure Three.js (vendor/three), no post-processing library.
 */

import { GlowStick } from "./glow.js";

export class LightStage {
  constructor(T, scene) {
    this.T = T;
    // The reflection: under the floor (y < 0), faint.
    this.reflect = new GlowStick(T, { trails: false });
    scene.add(this.reflect.object);
    this.mirror = {};

    // The cone of light.
    this.coneMat = new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(0xeef1fb) }, uAlpha: { value: 0.085 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
          float a = f * uAlpha * (0.35 + 0.65 * vY) * smoothstep(1.0, 0.8, vY) * smoothstep(0.0, 0.12, vY);
          gl_FragColor = vec4(uColor, a);
        }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    this.cone = new T.Mesh(new T.CylinderGeometry(0.16, 1.05, 3.1, 48, 1, true), this.coneMat);
    this.cone.position.y = 1.55;
    scene.add(this.cone);

    // Dust: motes rising slowly through the light.
    const N = 240, pos = new Float32Array(N * 3), seed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1.5;
      pos.set([Math.cos(a) * r, Math.random() * 2.8, Math.sin(a) * r], i * 3);
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("seed", new T.BufferAttribute(seed, 3));
    this.dustMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uCenter: { value: new T.Vector2() }, uColor: { value: new T.Color(0xeef1fb) } },
      vertexShader: `attribute vec3 seed; uniform float uTime, uScale; uniform vec2 uCenter; varying float vA;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * 0.05 * (0.4 + seed.x), 2.8);
          p.x += sin(uTime * 0.3 + seed.y * 6.283) * 0.1;
          p.z += cos(uTime * 0.23 + seed.z * 6.283) * 0.1;
          p.xz += uCenter;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.012 + 0.02 * seed.x) * uScale / -mv.z;
          float r = length(p.xz - uCenter);
          vA = (1.0 - smoothstep(0.25, 1.4, r)) * smoothstep(0.0, 0.35, p.y) * smoothstep(2.8, 2.1, p.y) * (0.3 + 0.7 * seed.z);
        }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d) * vA * 0.8; gl_FragColor = vec4(uColor, a); }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.dust = new T.Points(g, this.dustMat);
    this.dust.frustumCulled = false;
    scene.add(this.dust);
  }

  /** Follow the figure: pose P (scene space), its colour, the camera, the canvas height in device px. */
  update(P, colour, camera, { grow = 1, now = performance.now(), height = 800 } = {}) {
    const M = this.mirror;
    for (const k in P) { const v = P[k]; M[k] = Array.isArray(v) ? [v[0], -v[1] * 0.3, v[2]] : v; }   // squashed: a smear in a glossy floor, not a second figure
    this.reflect.update(M, colour, camera, { grow, fade: 0.14, now });
    const hx = (P.hipL[0] + P.hipR[0]) / 2, hz = (P.hipL[2] + P.hipR[2]) / 2;
    this.cone.position.x = hx; this.cone.position.z = hz;
    this.coneMat.uniforms.uColor.value.set(colour).lerp(new this.T.Color(0xffffff), 0.4);
    this.coneMat.uniforms.uAlpha.value = 0.085 * grow;
    const u = this.dustMat.uniforms;
    u.uTime.value = now / 1000;
    u.uCenter.value.set(hx, hz);
    u.uColor.value.set(colour).lerp(new this.T.Color(0xffffff), 0.6);
    u.uScale.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
}

/**
 * Bloom: render the scene to a texture, blur it at a quarter and an eighth
 * of the size (separable gaussian), and add both back over the sharp render.
 * The canvas keeps the sharp render's alpha, so the bloom only adds light.
 */
export class Bloom {
  constructor(T, renderer, { strength = [0.62, 0.5] } = {}) {
    this.T = T; this.r = renderer; this.k = strength;
    const opt = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.scene = new T.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: 4 });
    this.q = [new T.WebGLRenderTarget(4, 4, opt), new T.WebGLRenderTarget(4, 4, opt)];
    this.e = [new T.WebGLRenderTarget(4, 4, opt), new T.WebGLRenderTarget(4, 4, opt)];
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.post = new T.Scene(); this.post.add(this.quad);
    const vert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
    this.copy = new T.ShaderMaterial({ uniforms: { tMap: { value: null } }, vertexShader: vert, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; void main() { gl_FragColor = texture2D(tMap, vUv); }` });
    this.blur = new T.ShaderMaterial({ uniforms: { tMap: { value: null }, uStep: { value: new T.Vector2() } }, vertexShader: vert, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep;
        void main() {
          vec4 c = texture2D(tMap, vUv) * 0.2270270;
          c += (texture2D(tMap, vUv + uStep * 1.3846154) + texture2D(tMap, vUv - uStep * 1.3846154)) * 0.3162162;
          c += (texture2D(tMap, vUv + uStep * 3.2307692) + texture2D(tMap, vUv - uStep * 3.2307692)) * 0.0702703;
          gl_FragColor = c;
        }` });
    this.mix = new T.ShaderMaterial({ uniforms: { tScene: { value: null }, tA: { value: null }, tB: { value: null }, uK: { value: new T.Vector2(...strength) } },
      vertexShader: vert, depthTest: false, depthWrite: false, blending: T.NoBlending,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tA, tB; uniform vec2 uK;
        void main() {
          vec4 s = texture2D(tScene, vUv);
          vec3 glow = texture2D(tA, vUv).rgb * uK.x + texture2D(tB, vUv).rgb * uK.y;
          gl_FragColor = vec4(s.rgb + glow, s.a);
        }` });
    this.w = 0; this.h = 0;
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.scene.setSize(w, h);
    const q = [Math.max(1, w >> 2), Math.max(1, h >> 2)], e = [Math.max(1, w >> 3), Math.max(1, h >> 3)];
    this.q.forEach((t) => t.setSize(...q));
    this.e.forEach((t) => t.setSize(...e));
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.post, this.cam); }

  render(scene, camera) {
    const r = this.r, T = this.T;
    r.setRenderTarget(this.scene); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, camera);
    const blurInto = ([a, b], src, spread) => {
      this.copy.uniforms.tMap.value = src; this.pass(this.copy, a);
      for (let i = 0; i < 2; i++) {
        this.blur.uniforms.tMap.value = a.texture; this.blur.uniforms.uStep.value.set(spread / a.width, 0); this.pass(this.blur, b);
        this.blur.uniforms.tMap.value = b.texture; this.blur.uniforms.uStep.value.set(0, spread / a.height); this.pass(this.blur, a);
      }
    };
    blurInto(this.q, this.scene.texture, 1.2);
    blurInto(this.e, this.q[0].texture, 1.6);
    const u = this.mix.uniforms;
    u.tScene.value = this.scene.texture; u.tA.value = this.q[0].texture; u.tB.value = this.e[0].texture;
    this.pass(this.mix, null);
    void T;
  }
}
