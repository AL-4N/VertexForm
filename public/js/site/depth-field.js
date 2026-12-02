/**
 * depth-field.js — the space behind the whole homepage, in real depth (on
 * the stage, stage.js, as a backdrop pass after the atmosphere's smoke):
 *
 *   points        a field of faint tracking points through a long tunnel of
 *                 space, sparse in the middle where the words are.
 *   bodies        stick figures made of 33 points standing at different
 *                 depths along the way, as if other people were being
 *                 measured in the distance; each faces a little to one side.
 *   the camera    flies forward through it as you scroll (the page scrolls
 *                 in) and leans toward the pointer, so it has parallax.
 *
 * Everything is additive and faint, so text over it stays crisp; points
 * fade in out of the distance and out as they pass the camera. Its own
 * scene and camera (the stage's camera belongs to stage-body.js). Wide
 * screens with a GPU; reduced motion draws it still.
 */

import { useStage } from "./stage.js";
import { onBudget } from "./budget.js";

// A person facing you (MediaPipe's body points 11 to 32), in a 240 × 340 box.
const BODY = [[158, 82], [82, 82], [176, 132], [64, 132], [186, 180], [54, 180], [190, 194], [50, 194], [186, 197], [54, 197], [181, 191], [59, 191],
  [142, 182], [98, 182], [146, 250], [94, 250], [148, 314], [92, 314], [145, 326], [95, 326], [160, 330], [80, 330]];
const BONES = [[0, 1], [0, 2], [2, 4], [1, 3], [3, 5], [0, 12], [1, 13], [12, 13], [12, 14], [14, 16], [13, 15], [15, 17], [16, 18], [17, 19], [16, 20], [17, 21]];
const DEPTH = 150;                           // how far the tunnel runs

export function mountDepthField() {
  if (!matchMedia("(min-width: 760px)").matches) return null;
  return useStage((ctx) => {
    const { THREE: T, passes, reduced } = ctx;
    // The frame budget (budget.js): at level 2 the field fades out and stops drawing.
    const fadeU = { value: 1 };
    let fadeWant = 1;
    onBudget((l) => { fadeWant = l >= 2 ? 0 : 1; ctx.request(); });
    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(55, 1, 0.1, DEPTH + 20);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

    // The points, and the bodies' joints, in one draw.
    const pts = [], size = [], tone = [];
    for (let i = 0; i < 1300; i++) {
      const a = rand() * Math.PI * 2, r = 3.2 + Math.pow(rand(), 0.7) * 16;
      pts.push(Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.85, -rand() * DEPTH);
      size.push(0.5 + rand() * 1.2); tone.push(rand());
    }
    // The bodies: one every 22 units, alternating sides, a little turned.
    const lines = [];
    for (let k = 0; k < 6; k++) {
      const z = -18 - k * 22, side = k % 2 ? 1 : -1, x0 = side * (5.5 + rand() * 2.5), y0 = -2.2 + rand() * 0.8;
      const yaw = side * (0.35 + rand() * 0.4), h = 4.2 / 340;
      const at = ([px, py]) => { const lx = (px - 120) * h, ly = (340 - py) * h; return [x0 + lx * Math.cos(yaw), y0 + ly, z + lx * Math.sin(yaw)]; };
      BODY.forEach((p) => { pts.push(...at(p)); size.push(1.6); tone.push(1.2); });
      BONES.forEach(([a, b]) => lines.push(...at(BODY[a]), ...at(BODY[b])));
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setAttribute("size", new T.Float32BufferAttribute(size, 1));
    g.setAttribute("tone", new T.Float32BufferAttribute(tone, 1));
    const fade = `float fade(float d) { return smoothstep(${(DEPTH * 0.7).toFixed(1)}, ${(DEPTH * 0.35).toFixed(1)}, d) * smoothstep(5.0, 16.0, d); }`;
    const pm = new T.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uTime: { value: 0 }, uFade: fadeU },
      vertexShader: `attribute float size, tone; uniform float uScale, uTime, uFade; varying float vA; varying float vT; ${fade}
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = size * 0.05 * uScale / d;
          float tw = tone > 1.0 ? 1.0 : 0.6 + 0.4 * sin(uTime * (0.6 + tone) + tone * 40.0);
          vA = fade(d) * tw * (tone > 1.0 ? 0.5 : 0.32) * uFade;
          vT = tone;
        }`,
      fragmentShader: `varying float vA; varying float vT;
        void main() {
          float d = length(gl_PointCoord - 0.5), a = smoothstep(0.5, 0.0, d) * vA;
          vec3 c = vT > 1.0 ? vec3(0.78, 0.94, 0.31) : mix(vec3(0.55, 0.66, 0.9), vec3(0.7, 0.95, 0.85), vT);
          gl_FragColor = vec4(c, a);
        }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
    });
    const points = new T.Points(g, pm);
    points.frustumCulled = false;
    scene.add(points);
    const lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
    const lm = new T.ShaderMaterial({
      uniforms: { uFade: fadeU },
      vertexShader: `uniform float uFade; varying float vA; ${fade}
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vA = fade(-mv.z) * 0.2 * uFade; }`,
      fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(0.78, 0.94, 0.31, vA); }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
    });
    const bones = new T.LineSegments(lg, lm);
    bones.frustumCulled = false;
    scene.add(bones);

    // Where the camera wants to be: forward with the scroll, toward the pointer.
    const want = { z: 0, x: 0, y: 0 }, at = { z: 0, x: 0, y: 0 };
    let ptr = { x: 0, y: 0 };
    if (!reduced) addEventListener("pointermove", (e) => { ptr = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; }, { passive: true });
    let aspect = 0;
    passes.push((r) => { if (fadeU.value > 0) r.render(scene, cam); });

    return (s, dt, t) => {
      const w = ctx.width || innerWidth, h = ctx.height || innerHeight;
      if (w / h !== aspect) { aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); }
      pm.uniforms.uScale.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
      pm.uniforms.uTime.value = reduced ? 0 : t;
      want.z = -(s?.overall ?? 0) * (DEPTH - 30);
      want.x = ptr.x * 1.6; want.y = -ptr.y * 1.1;
      const k = reduced ? 1 : 1 - Math.exp(-dt * 3.2);
      for (const key of ["z", "x", "y"]) at[key] += (want[key] - at[key]) * k;
      cam.position.set(at.x, at.y, at.z + 4);
      cam.lookAt(at.x * 0.35, at.y * 0.35, at.z - 20);
      const f = fadeU.value;
      fadeU.value = reduced ? fadeWant : f + (fadeWant - f) * Math.min(1, dt * 3);
      if (Math.abs(fadeU.value - fadeWant) < 0.01) fadeU.value = fadeWant;
      return !reduced && (fadeU.value !== fadeWant || Math.abs(want.z - at.z) > 0.01 || Math.abs(want.x - at.x) > 0.001 || Math.abs(want.y - at.y) > 0.001);
    };
  });
}
