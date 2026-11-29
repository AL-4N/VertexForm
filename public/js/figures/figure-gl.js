/**
 * figure-gl.js — the hero's figure in real 3D (Three.js, vendor/three): the
 * stick figure drawn in light (glow.js), with the hero's 2D canvases.
 *
 * It draws only the figure. The floor grid, protractor ring, angle marks
 * and coach notes stay on the 2D canvases above and below it (scene3d.js),
 * and both use the same camera: a Scene's camera (position, target, focal
 * length, where the target sits on the canvas) is copied onto a Three.js
 * perspective camera each frame, so everything lines up exactly.
 *
 * With { stage: true } (the hero) it's a lit set: the figure's reflection in
 * a glossy floor, a cone of light from above, dust in the light, and bloom
 * over the whole render (light-stage.js). If the bloom's render targets
 * can't be made, it draws plainly.
 */

import * as THREE from "../../vendor/three/three.module.min.js";
import { GlowStick } from "./glow.js";
import { LightStage, Bloom } from "./light-stage.js";

export class GLFigure {
  /** Throws if WebGL isn't available; callers fall back to the 2D figure. */
  constructor(canvas, { stage = false } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;    // keep the grade colours true
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    this.figure = new GlowStick(THREE);
    this.scene.add(this.figure.object);
    this.w = 0; this.h = 0;
    this.clip = null;
    if (stage) {
      try { this.lights = new LightStage(THREE, this.scene); this.bloom = new Bloom(THREE, this.renderer); }
      catch { this.lights = this.bloom = null; }
    }
  }

  /** Copy a scene3d Scene's camera (from scene.camera()) onto the Three.js one. */
  syncCamera(scene, cam) {
    const { w, h } = scene;
    if (w !== this.w || h !== this.h || scene.dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = scene.dpr;
      this.renderer.setPixelRatio(scene.dpr);
      this.renderer.setSize(w, h, false);
      this.bloom?.resize(Math.round(w * scene.dpr), Math.round(h * scene.dpr));
    }
    const c = this.camera;
    c.fov = (2 * Math.atan(h / (2 * cam.focal)) * 180) / Math.PI;
    c.aspect = w / h;
    c.position.set(...cam.C);
    c.up.set(0, 1, 0);
    c.lookAt(...scene.target);
    // Put the target where the 2D scene puts it on the canvas.
    c.setViewOffset(w, h, w / 2 - cam.cx, h / 2 - cam.cy, w, h);
    c.updateProjectionMatrix();
  }

  /**
   * Draw the figure at pose P (scene space) in colour. grow 0..1: the intro
   * (each bone drawn out from its first joint). frames: the clip's frames;
   * a new clip clears the trails so they don't streak across the change.
   */
  render(scene, cam, P, colour, { grow = 1, frames = null } = {}) {
    this.syncCamera(scene, cam);
    if (frames !== this.clip) { this.clip = frames; this.figure.resetTrails(); }
    this.figure.update(P, colour, this.camera, { grow });
    this.lights?.update(P, colour, this.camera, { grow, height: this.h * (this.dpr || 1) });
    if (this.bloom) {
      // A machine that can't keep up loses the bloom (the figure stays): if
      // frames run long for about two seconds, it draws plainly from then on.
      const now = performance.now(), dt = this.lastT ? now - this.lastT : 16;
      this.lastT = now;
      this.slow = dt > 24 && dt < 200 ? (this.slow || 0) + 1 : Math.max(0, (this.slow || 0) - 2);
      if (this.slow > 90) this.bloom = null;
      else {
        try { this.bloom.render(this.scene, this.camera); return; }
        catch { this.bloom = null; }
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
