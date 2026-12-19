// builder.js — zet een JSON-modelbeschrijving om in een 3D-printbare geometrie.
// Eenheden: millimeter. Z-as wijst omhoog (zoals in slicers).
import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const DEG = Math.PI / 180;
const MAX_NODES = 2000;

/** Fonts that the model may use for text. Loaded on demand by the caller. */
export const FONT_NAMES = ['helvetiker_bold', 'optimer_bold', 'gentilis_bold', 'helvetiker_regular'];

export class BuildError extends Error {}

function num(v, name, def) {
  if (v === undefined || v === null) {
    if (def !== undefined) return def;
    throw new BuildError(`Waarde "${name}" ontbreekt`);
  }
  const n = Number(v);
  if (!Number.isFinite(n)) throw new BuildError(`Waarde "${name}" is geen getal: ${JSON.stringify(v)}`);
  return n;
}
function vec3(v, name, def = [0, 0, 0]) {
  if (v === undefined || v === null) return def.slice();
  if (typeof v === 'number') return [v, v, v];
  if (!Array.isArray(v) || v.length !== 3) throw new BuildError(`"${name}" moet [x, y, z] zijn`);
  return v.map((x, i) => num(x, `${name}[${i}]`));
}
function points2(v, name) {
  if (!Array.isArray(v) || v.length < 3) throw new BuildError(`"${name}" heeft minstens 3 punten nodig`);
  return v.map((p, i) => {
    if (!Array.isArray(p) || p.length < 2) throw new BuildError(`${name}[${i}] moet [x, y] zijn`);
    return new THREE.Vector2(num(p[0], `${name}[${i}][0]`), num(p[1], `${name}[${i}][1]`));
  });
}

function nodeMatrix(node) {
  const m = new THREE.Matrix4();
  const p = vec3(node.pos ?? node.position, 'pos');
  const r = vec3(node.rot ?? node.rotation, 'rot');
  const s = vec3(node.scale, 'scale', [1, 1, 1]);
  m.compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'XYZ')),
    new THREE.Vector3(...s)
  );
  return m;
}

/** Keep only position + normal, no groups, so CSG and merging work on every shape. */
function clean(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
  }
  g.clearGroups();
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

function applyMatrix(geo, m) {
  geo.applyMatrix4(m);
  // A mirror (negative scale) flips triangle winding; flip it back so the solid stays closed.
  if (m.determinant() < 0) flipWinding(geo);
  return geo;
}
function flipWinding(geo) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i += 3) {
    for (const attr of [pos, nor]) {
      if (!attr) continue;
      const x = attr.getX(i + 1), y = attr.getY(i + 1), z = attr.getZ(i + 1);
      attr.setXYZ(i + 1, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2));
      attr.setXYZ(i + 2, x, y, z);
    }
  }
  if (nor) for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
}

export class ModelBuilder {
  constructor({ fonts = {}, onProgress } = {}) {
    this.fonts = fonts;
    this.onProgress = onProgress;
    this.evaluator = new Evaluator();
    this.evaluator.attributes = ['position', 'normal'];
    this.evaluator.useGroups = false;
    this.count = 0;
  }

  /** Lists font names used in a model, so the caller can load them first. */
  static fontsUsed(node, out = new Set()) {
    if (!node || typeof node !== 'object') return out;
    if (node.type === 'text') out.add(FONT_NAMES.includes(node.font) ? node.font : FONT_NAMES[0]);
    for (const c of node.children || []) ModelBuilder.fontsUsed(c, out);
    if (node.child) ModelBuilder.fontsUsed(node.child, out);
    return out;
  }

  build(node) {
    this.count = 0;
    const geo = this.node(node, 'model');
    geo.computeBoundingBox();
    return geo;
  }

  node(node, path) {
    if (!node || typeof node !== 'object') throw new BuildError(`${path}: ongeldig onderdeel`);
    if (++this.count > MAX_NODES) throw new BuildError(`Model heeft meer dan ${MAX_NODES} onderdelen`);
    const type = String(node.type || '').toLowerCase();
    let geo;
    try {
      geo = this.shape(type, node, path);
    } catch (e) {
      if (e instanceof BuildError) throw e;
      throw new BuildError(`${path} (${type}): ${e.message}`);
    }
    return applyMatrix(geo, nodeMatrix(node));
  }

  children(node, path) {
    const list = node.children;
    if (!Array.isArray(list) || list.length === 0) throw new BuildError(`${path}: "children" is leeg`);
    return list.map((c, i) => this.node(c, `${path}.children[${i}]`));
  }

  csg(geos, op) {
    let result = new Brush(geos[0]);
    result.updateMatrixWorld();
    for (let i = 1; i < geos.length; i++) {
      const b = new Brush(geos[i]);
      b.updateMatrixWorld();
      result = this.evaluator.evaluate(result, b, op);
      result.updateMatrixWorld();
    }
    return clean(result.geometry);
  }

  shape(type, n, path) {
    switch (type) {
      case 'box':
      case 'cube': {
        const s = vec3(n.size, 'size', [10, 10, 10]);
        return clean(new THREE.BoxGeometry(s[0], s[1], s[2]));
      }
      case 'roundedbox': {
        const s = vec3(n.size, 'size', [10, 10, 10]);
        const r = Math.min(num(n.radius, 'radius', 1), Math.min(...s) / 2 - 0.01);
        return clean(new RoundedBoxGeometry(s[0], s[1], s[2], 4, Math.max(r, 0.01)));
      }
      case 'cylinder':
      case 'cone': {
        const r = n.r ?? (n.d !== undefined ? n.d / 2 : undefined);
        const r1 = num(n.r1 ?? r, 'r1');
        const r2 = num(n.r2 ?? r, 'r2');
        const h = num(n.h, 'h');
        const seg = Math.round(num(n.segments, 'segments', 64));
        const g = new THREE.CylinderGeometry(Math.max(r2, 0.0001), Math.max(r1, 0.0001), h, Math.max(3, Math.min(seg, 256)));
        g.rotateX(Math.PI / 2); // as Y → Z; r1 is now the bottom, r2 the top
        return clean(g);
      }
      case 'sphere': {
        const r = num(n.r ?? (n.d !== undefined ? n.d / 2 : undefined), 'r');
        const seg = Math.round(num(n.segments, 'segments', 48));
        return clean(new THREE.SphereGeometry(r, Math.min(seg, 128), Math.min(Math.round(seg / 2), 64)));
      }
      case 'torus': {
        const R = num(n.R, 'R');
        const r = num(n.r, 'r');
        return clean(new THREE.TorusGeometry(R, r, 32, 96));
      }
      case 'extrude': {
        const shape = new THREE.Shape(points2(n.points, 'points'));
        for (const [i, h] of (n.holes || []).entries()) shape.holes.push(new THREE.Path(points2(h, `holes[${i}]`)));
        const g = new THREE.ExtrudeGeometry(shape, { depth: num(n.h, 'h'), bevelEnabled: false, curveSegments: 24 });
        return clean(g);
      }
      case 'lathe': {
        const pts = points2(n.points, 'points').map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
        // close the profile on the axis, so the solid is watertight
        if (pts[0].x > 0) pts.unshift(new THREE.Vector2(0, pts[0].y));
        if (pts[pts.length - 1].x > 0) pts.push(new THREE.Vector2(0, pts[pts.length - 1].y));
        const seg = Math.round(num(n.segments, 'segments', 96));
        const g = new THREE.LatheGeometry(pts, Math.max(8, Math.min(seg, 256)));
        g.rotateX(Math.PI / 2); // axis Y → Z
        g.deleteAttribute('uv');
        g.deleteAttribute('normal');
        const merged = BufferGeometryUtils.mergeVertices(g, 1e-4);
        merged.computeVertexNormals();
        return clean(merged);
      }
      case 'text': {
        const fontName = FONT_NAMES.includes(n.font) ? n.font : FONT_NAMES[0];
        const font = this.fonts[fontName];
        if (!font) throw new BuildError(`Lettertype ${fontName} is niet geladen`);
        const text = String(n.text ?? '').slice(0, 200);
        if (!text.trim()) throw new BuildError(`${path}: tekst is leeg`);
        const g = new TextGeometry(text, {
          font, size: num(n.size, 'size', 10), depth: num(n.h, 'h', 2), curveSegments: 8, bevelEnabled: false,
        });
        g.computeBoundingBox();
        const bb = g.boundingBox;
        g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
        // letters are separate solids; union them so overlapping glyphs print cleanly
        return clean(g);
      }
      case 'union':
      case 'group': {
        const geos = this.children(n, path);
        if (geos.length === 1) return geos[0];
        try { return this.csg(geos, ADDITION); }
        catch { return clean(BufferGeometryUtils.mergeGeometries(geos)); }
      }
      case 'difference': {
        const geos = this.children(n, path);
        return geos.length === 1 ? geos[0] : this.csg(geos, SUBTRACTION);
      }
      case 'intersection': {
        const geos = this.children(n, path);
        return geos.length === 1 ? geos[0] : this.csg(geos, INTERSECTION);
      }
      case 'hull': {
        const geos = this.children(n, path);
        const pts = [];
        for (const g of geos) {
          const p = g.attributes.position;
          const step = Math.max(1, Math.floor(p.count / 4000));
          for (let i = 0; i < p.count; i += step) pts.push(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
        }
        return clean(new ConvexGeometry(pts));
      }
      case 'repeat': {
        const count = Math.round(num(n.count, 'count'));
        if (count < 1 || count > 200) throw new BuildError(`${path}: "count" moet tussen 1 en 200 liggen`);
        const off = vec3(n.offset, 'offset');
        const rot = vec3(n.rotate, 'rotate');
        if (!n.child) throw new BuildError(`${path}: "child" ontbreekt`);
        const base = this.node(n.child, `${path}.child`);
        const geos = [];
        for (let i = 0; i < count; i++) {
          const m = new THREE.Matrix4().compose(
            new THREE.Vector3(off[0] * i, off[1] * i, off[2] * i),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] * i * DEG, rot[1] * i * DEG, rot[2] * i * DEG, 'XYZ')),
            new THREE.Vector3(1, 1, 1)
          );
          geos.push(base.clone().applyMatrix4(m));
        }
        if (geos.length === 1) return geos[0];
        try { return this.csg(geos, ADDITION); }
        catch { return clean(BufferGeometryUtils.mergeGeometries(geos)); }
      }
      case 'mirror': {
        const axis = String(n.axis || 'x').toLowerCase();
        const s = [axis === 'x' ? -1 : 1, axis === 'y' ? -1 : 1, axis === 'z' ? -1 : 1];
        const geos = this.children(n, path);
        const g = geos.length === 1 ? geos[0] : this.csg(geos, ADDITION);
        return applyMatrix(g, new THREE.Matrix4().makeScale(...s));
      }
      default:
        throw new BuildError(`${path}: onbekend type "${n.type}"`);
    }
  }
}

/** Puts the model flat on the build plate (z = 0) and centred on X/Y. */
export function placeOnBed(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -bb.min.z);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Volume in mm³ (signed tetrahedra); good enough for a filament estimate. */
export function volumeOf(geo) {
  const p = geo.attributes.position;
  let v = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    v += a.dot(b.cross(c)) / 6;
  }
  return Math.abs(v);
}
