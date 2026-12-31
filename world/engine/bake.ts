import * as T from 'three';
import type { World } from './world';
import type { Game } from './game';
import { FULL } from './lod';
import './materials';

/**
 * Sunlight baked once. Nothing about a wall or a tree changes from one frame to
 * the next, so their shadows are drawn a single time into a large map of the
 * whole world. The small map that follows the visitor is then only redrawn for
 * people, animals, traffic and whatever is being kicked about.
 *
 * The baked map belongs to a second sun with no light of its own. In the shader
 * the first sun is dimmed by both maps and the second is passed over.
 */
const chunk = T.ShaderChunk as unknown as Record<string, string>, F = 'lights_fragment_begin';
const start = chunk[F].indexOf('directionalLight = directionalLights[ i ];'), end = chunk[F].indexOf('#pragma unroll_loop_end', start);
if (start > 0 && end > start) {
  const body = chunk[F].slice(start, end), at = body.lastIndexOf('}'), inner = body.slice(0, at).replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \)[^;]*;/, '').replace(/(?:if \( REACHES \) \{ )?(RE_Direct\( directLight,[^;]*;)(?: \})?/, `if ( REACHES ) {
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( receiveShadow ) { float lit = 1.;
			#if NUM_DIR_LIGHT_SHADOWS > 1
			DirectionalLightShadow baked = directionalLightShadows[ 1 ]; lit = getShadow( directionalShadowMap[ 1 ], baked.shadowMapSize, baked.shadowIntensity, baked.shadowBias, baked.shadowRadius, vDirectionalShadowCoord[ 1 ] );
			#endif
			if ( lit > 0. ) lit *= getShadowMoving( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
			directLight.color *= lit; }
		#endif
		$1 }`);
  chunk[F] = chunk[F].slice(0, start) + '\n#if UNROLLED_LOOP_INDEX == 0\n' + inner + '\n#endif\n' + body.slice(at) + chunk[F].slice(end);
} else console.warn('shader part moved: sunlight');

/** A shadow map without the picture nobody looks at: the one three.js makes carries four bytes a point next to the depth, this one carries one. */
function shade(n: number) { const t = new T.WebGLRenderTarget(n, n, { format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), d = (t.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType)); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; return t; }
/** One map is enough: only the world being walked in needs its shadows. */
let map: T.WebGLRenderTarget | null = null;
/** Looks at nothing, so that drawing with it only draws shadows. */
const ALL = new T.OrthographicCamera(-.01, .01, .01, -.01, .01, .02); ALL.layers.enableAll(); ALL.position.y = -4000; ALL.updateMatrixWorld();
const NONE = (() => { const t = new T.WebGLRenderTarget(1, 1), d = (t.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; return t; })(), POST = new T.WebGLRenderTarget(4, 4);

/** The part of a world that never moves, found by letting its clockwork run for a moment and seeing what stayed put. */
export function movers(w: World, g: Game) {
  const root = w.root, was = new Map<T.Object3D, number[]>(), look = (o: T.Object3D) => o.matrixWorld.elements.slice(), far = new T.Vector3(1e4, 0, 1e4), pos = g.player.pos.clone(), mode = g.mode, out = new Set<T.Object3D>();
  root.updateMatrixWorld(true); root.traverse((o: any) => { if (o.isMesh) was.set(o, look(o)); if (o.isSkinnedMesh) out.add(o); }); const inst = new Map([...was.keys()].filter((o: any) => o.isInstancedMesh).map((o: any) => [o, o.instanceMatrix.version]));
  // out of everybody's way, so nothing rings, opens or carries anyone off
  g.mode = 'shot'; g.player.pos.copy(far); try { for (const t of [2.7, 6.1]) for (const f of w.tick) f(.05, t); } finally { g.mode = mode; g.player.pos.copy(pos); }
  root.updateMatrixWorld(true); was.forEach((m, o) => { if (o.matrixWorld.elements.some((v, i) => Math.abs(v - m[i]) > 1e-6) || ((o as any).isInstancedMesh && (o as any).instanceMatrix.version !== inst.get(o))) out.add(o); });
  for (const a of w.actors) a.root.traverse((o) => out.add(o)); for (const t of w.phys.toys) t.o.traverse((o) => out.add(o)); return out;
}

export class Baked {
  light: T.DirectionalLight; still: T.Mesh[] = []; private moving: T.Mesh[] = []; private again = 0; ready = false;
  constructor(private w: World, g: Game, moves: Set<T.Object3D>) {
    g.r.initRenderTarget(NONE); const l = (this.light = new T.DirectionalLight('#000', 0)); l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.bias = -.0003; l.shadow.normalBias = .045; l.shadow.radius = 3; l.shadow.mapSize.set(8, 8); l.shadow.map = NONE; w.root.add(l, l.target);
    w.root.traverse((o: any) => { if (o.isMesh && o.castShadow && !o.userData.joined) (moves.has(o) ? this.moving : this.still).push(o); });
  }
  /** Something thought to stand still has moved: it casts its own shadow from now on, and the map is drawn again without it. */
  wake(o: any) { const i = this.still.indexOf(o); if (i < 0) return; this.still.splice(i, 1); this.moving.push(o); o.castShadow = true; this.again = .25; }
  /** Something that was part of a joined shape is on its own again. */
  loose(o: T.Mesh) { if (o.castShadow) { this.moving.push(o); this.again = .25; } }
  tick(dt: number, g: Game) { if (this.again > 0 && (this.again -= dt) <= 0 && this.ready) this.bake(g); }
  /** Draws the shadows of everything that stands still, or gives them back to the small map if baking is switched off. */
  bake(g: Game) {
    const w = this.w, r = g.r, l = this.light, s = w.sun, on = g.opt.bake && !!s, size = g.q.baked, e = Math.min(84, w.plan.r + 14), at = w.plan.at ?? [0, 0]; if (!s) return;
    const near = on ? g.q.shadow : g.q.shadowAll, half = on ? 26 : 34; if (s.shadow.mapSize.x !== near) { s.shadow.map?.depthTexture?.dispose(); s.shadow.map?.dispose(); s.shadow.map = null; s.shadow.mapSize.set(near, near); } const fresh = !s.shadow.map; s.shadow.map ??= shade(near); const sc = s.shadow.camera; if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
    if (map && map.width !== size) { map.depthTexture?.dispose(); map.dispose(); map = null; } l.shadow.map = map ??= shade(size); l.shadow.mapSize.set(size, size); l.shadow.radius = size / (e * 2) * .09; const c = l.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 320; c.updateProjectionMatrix();
    l.target.position.set(at[0], 0, at[1]); l.position.copy(l.target.position).addScaledVector(s.userData.dir, 170); l.updateMatrixWorld(); l.target.updateMatrixWorld();
    const masks = this.still.map((o) => o.layers.mask); this.moving.forEach((o) => (o.castShadow = false)); this.still.forEach((o) => { o.castShadow = on; o.layers.enable(0); }); w.root.updateMatrixWorld(true);
    // only shadows are wanted: the sky, sparks and flames are there from every side, and would be drawn into a picture nobody sees, with shaders made for nothing else
    const back = g.scene.background, idle: [T.Object3D, number][] = []; g.scene.background = null; g.scene.traverse((o: any) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !o.frustumCulled && !o.castShadow && o.layers.mask) { idle.push([o, o.layers.mask]); o.layers.mask = 0; } });
    const sm = r.shadowMap, was = r.getRenderTarget(), auto = sm.autoUpdate; sm.autoUpdate = true; l.shadow.needsUpdate = true; s.shadow.needsUpdate = fresh; s.shadow.autoUpdate = false; r.setRenderTarget(POST); FULL.on = true; r.render(g.scene, ALL); FULL.on = false; s.shadow.autoUpdate = true; sm.autoUpdate = auto; r.setRenderTarget(was); map = l.shadow.map as T.WebGLRenderTarget;
    g.scene.background = back; for (const [o, m] of idle) o.layers.mask = m; this.moving.forEach((o) => (o.castShadow = true)); this.still.forEach((o, i) => { o.castShadow = !on; o.layers.mask = masks[i]; }); this.again = 0; this.ready = true;
  }
  /** Hands the map on to the next world. */
  leave() { this.light.shadow.map = NONE; this.ready = false; }
}
