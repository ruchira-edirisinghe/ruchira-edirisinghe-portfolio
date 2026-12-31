import * as T from 'three';
import type { World } from './world';
import type { Game } from './game';
import { Lamps } from './lamps';
import { press } from './press';
import { heavy, Sift } from './sift';
import { ease } from './lod';
import { Lean } from './lean';
import { pack } from './pack';
import { Baked, movers } from './bake';
import { foggy } from './haze';
import { LITE } from './lite';
import { Board } from './ride';

/**
 * Gets a world onto the graphics card a little at a time, before anybody sees it:
 * its pictures, its shaders and its shapes. Nothing is left to do on the first
 * frame, which is what makes a gate open at once and a turn of the head smooth.
 */
export async function prime(w: World, g: Game) {
  const r = g.r, S = new T.Scene(), root = w.root, HID = 7, NOW = 8; w.lamps = new Lamps(root, g.lampN); w.lamps.update(new T.Vector3(w.spawn.x, 2, w.spawn.z), 0, true); const moves = movers(w, g); await w.rest(); const lean = (w.lean = new Lean(w, moves)); await lean.join(); lean.bones(); pack(root); await w.rest(); w.baked = new Baked(w, g, moves); if (w.sun) w.sun.castShadow = g.opt.shadow; w.baked.light.castShadow = g.opt.shadow; const board = w.ride ? (w.board = new Board(g, w.ride, w.deck)) : null; if (board) root.add(...board.parts); await w.rest();
  S.environment = w.envTex ?? null; S.background = w.bg ?? null; S.fog = g.air && w.air ? null : foggy(w); S.add(root); root.updateMatrixWorld(true);
  if (!g.w) g.warm(); const seen = new Set<any>(), tex: T.Texture[] = [], mats = new Set<T.Material>(), things: T.Object3D[] = [], lights: T.Object3D[] = [], add = (t: any) => { if (t?.isTexture && !t.isRenderTargetTexture && !seen.has(t) && t.image && t.version > 0) { seen.add(t); tex.push(t); } };
  root.traverse((o: any) => { if (o.isLight) lights.push(o); if (o.material && !o.userData.joined) { things.push(o); for (const m of [o.material].flat()) if (m && !mats.has(m)) { mats.add(m); for (const v of Object.values<any>(m)) add(v); for (const u of Object.values<any>(m.uniforms ?? {})) add(u?.value); } } });
  // slopes are packed another way than colours, so it matters which is which
  const relief = new Set<T.Texture>(); for (const m of mats as Set<any>) for (const k of ['normalMap', 'clearcoatNormalMap']) if (m[k]) relief.add(m[k]); const packed = await press(r, tex, relief, () => w.rest());
  const draw = (fn: () => void) => { const was = r.getRenderTarget(); r.setRenderTarget(LITE.on ? null : g.comp.inputBuffer); try { fn(); } finally { r.setRenderTarget(was); } };
  // light laid over the picture must not bring the air along a second time
  if (LITE.on) for (const m of mats as Set<any>) if (m.blending === T.AdditiveBlending) m.fog = false;
  // the lights are always the same ones, so they are handed over instead of being looked for in the whole world every time
  const lit = [...lights]; S.traverseVisible = (f) => lit.forEach((l) => f(l)); for (const c of [...root.children]) { c.traverseVisible = () => {}; draw(() => r.compile(c, g.cam, S)); delete (c as any).traverseVisible; await w.rest(); }
  w.grove.warm(r, (o) => r.compile(o, g.cam, S)); delete (S as any).traverseVisible;
  // the card builds the shaders on its own, so the pictures go up meanwhile
  await packed.all; for (const t of tex) { r.initTexture(t); await w.rest(); }
  for (const o of things) if (heavy(o)) { void ease((o as T.Mesh).geometry, !!o.userData.piece); await w.rest(); }
  let left = [...(r.info.programs ?? [])] as any[]; for (const t0 = performance.now(); (left = left.filter((p) => p.program && !p.isReady())).length && performance.now() - t0 < 15000;) await new Promise((f) => setTimeout(f, 12));
  // shapes: drawn a few at a time into a picture nobody looks at
  const rt = LITE.on ? null : new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType }), cam = g.cam.clone(); cam.layers.set(NOW); root.traverse((o) => o.layers.set(HID)); lights.forEach((l) => l.layers.enable(NOW)); const auto = r.shadowMap.autoUpdate;
  for (let i = 0; i < things.length;) { const now = things.slice(i, (i += w.hurry ? 60 : 10)), cull = now.map((o) => o.frustumCulled); now.forEach((o) => { o.layers.enable(NOW); o.frustumCulled = false; }); const was = r.getRenderTarget(); r.shadowMap.autoUpdate = true; r.setRenderTarget(rt); if (!rt) r.setViewport(0, 0, 8, 8); r.render(S, cam); if (!rt) r.setViewport(0, 0, innerWidth, innerHeight); r.setRenderTarget(was); r.shadowMap.autoUpdate = auto; now.forEach((o, j) => { o.layers.set(HID); o.frustumCulled = cull[j]; }); await w.rest(); }
  root.traverse((o) => o.layers.set(0)); lean.hide(); if (board) root.remove(...board.parts); rt?.dispose(); S.remove(root); const sift = (w.sift = new Sift(w)); lean.onOut = (o) => { sift.add(o); w.baked!.loose(o); }; void sift.plainer(() => w.breathe(), g.player.actor?.root);
}
