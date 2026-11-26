import { cross3, norm3, sub3 } from './math3d.js';
import { getHarborRunway, getSailboats, getSeaArchPortal, getWildfireSite, getWorldLandmarks, sampleTerrainHeight } from './world.js';

export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.mats = [];
    this.indices = [];
  }

  pushVertex(p, n, c, mat = 0) {
    const idx = this.positions.length / 3;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.colors.push(c[0], c[1], c[2]);
    this.mats.push(mat);
    return idx;
  }

  addTri(a, b, c, color, mat = 0, flip = false) {
    const p1 = flip ? c : b, p2 = flip ? b : c;
    const n = norm3(cross3(sub3(p1, a), sub3(p2, a)));
    const i0 = this.pushVertex(a, n, color, mat);
    const i1 = this.pushVertex(p1, n, color, mat);
    const i2 = this.pushVertex(p2, n, color, mat);
    this.indices.push(i0, i1, i2);
  }

  addQuad(a, b, c, d, color, mat = 0) {
    this.addTri(a, b, c, color, mat);
    this.addTri(a, c, d, color, mat);
  }

  addBox(cx, cy, cz, sx, sy, sz, color, mat = 0, rx = 0, ry = 0, rz = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const corners = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
    ].map(([x0, y0, z0]) => {
      let x = x0, y = y0, z = z0;
      if (rx) { const c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c]; }
      if (rz) { const c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c]; }
      if (ry) { const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c]; }
      return [cx + x, cy + y, cz + z];
    });
    for (const [i0, i1, i2, i3] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) {
      this.addQuad(corners[i0], corners[i1], corners[i2], corners[i3], color, mat);
    }
  }

  addBeam(a, b, radius, color, mat = 0, sides = 6) {
    const axis = sub3(b, a);
    const len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-4) return;
    const dir = [axis[0] / len, axis[1] / len, axis[2] / len];
    const u = norm3(cross3(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const v = norm3(cross3(dir, u));
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2;
      const o0 = [(u[0] * Math.cos(t0) + v[0] * Math.sin(t0)) * radius, (u[1] * Math.cos(t0) + v[1] * Math.sin(t0)) * radius, (u[2] * Math.cos(t0) + v[2] * Math.sin(t0)) * radius];
      const o1 = [(u[0] * Math.cos(t1) + v[0] * Math.sin(t1)) * radius, (u[1] * Math.cos(t1) + v[1] * Math.sin(t1)) * radius, (u[2] * Math.cos(t1) + v[2] * Math.sin(t1)) * radius];
      this.addQuad([a[0] + o0[0], a[1] + o0[1], a[2] + o0[2]], [a[0] + o1[0], a[1] + o1[1], a[2] + o1[2]], [b[0] + o1[0], b[1] + o1[1], b[2] + o1[2]], [b[0] + o0[0], b[1] + o0[1], b[2] + o0[2]], color, mat);
    }
  }

  addCylinderY(cx, y0, y1, r0, r1, sides, color, mat = 0, cz = 0) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      const p00 = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0];
      const p01 = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const p11 = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1];
      const p10 = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      this.addQuad(p00, p10, p11, p01, color, mat);
      if (r1 > 0.01) this.addTri([cx, y1, cz], p11, p10, color, mat);
      if (r0 > 0.01) this.addTri([cx, y0, cz], p00, p01, color, mat);
    }
  }

  addSphere(cx, cy, cz, rx, ry, rz, segU, segV, color, mat = 0) {
    const pt = (p, t) => [cx + Math.cos(p) * Math.cos(t) * rx, cy + Math.sin(p) * ry, cz + Math.cos(p) * Math.sin(t) * rz];
    for (let v = 0; v < segV; v++) {
      const phi0 = (v / segV) * Math.PI - Math.PI * 0.5;
      const phi1 = ((v + 1) / segV) * Math.PI - Math.PI * 0.5;
      for (let u = 0; u < segU; u++) {
        const th0 = (u / segU) * Math.PI * 2, th1 = ((u + 1) / segU) * Math.PI * 2;
        const a = pt(phi0, th0), b = pt(phi0, th1), c = pt(phi1, th1), d = pt(phi1, th0);
        if (v > 0) this.addTri(a, d, c, color, mat);
        if (v < segV - 1) this.addTri(a, c, b, color, mat);
      }
    }
  }

  toArrays() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      mats: new Float32Array(this.mats),
      indices: new Uint32Array(this.indices),
    };
  }
}

export function buildBiplaneSeaplaneMesh() {
  const m = new MeshBuilder();
  const vermilion = [0.88, 0.16, 0.12], deepRed = [0.64, 0.10, 0.08], cream = [0.96, 0.91, 0.80];
  const gold = [0.91, 0.72, 0.28], darkMetal = [0.20, 0.23, 0.28], mahogany = [0.50, 0.27, 0.14];
  const hullSilver = [0.80, 0.83, 0.86], canopyGlass = [0.22, 0.44, 0.62];

  const stations = [
    { z: -2.45, rx: 0.42, ry: 0.42, y: 0.08, col: gold, mat: 0.96 },
    { z: -2.14, rx: 0.60, ry: 0.60, y: 0.08, col: vermilion, mat: 0.92 },
    { z: -1.45, rx: 0.64, ry: 0.66, y: 0.10, col: vermilion, mat: 0.92 },
    { z: -0.45, rx: 0.62, ry: 0.66, y: 0.10, col: vermilion, mat: 0.90 },
    { z: 0.65, rx: 0.54, ry: 0.60, y: 0.08, col: cream, mat: 0.85 },
    { z: 1.95, rx: 0.36, ry: 0.45, y: 0.12, col: vermilion, mat: 0.90 },
    { z: 3.35, rx: 0.16, ry: 0.26, y: 0.16, col: vermilion, mat: 0.88 },
    { z: 4.15, rx: 0.05, ry: 0.14, y: 0.18, col: cream, mat: 0.85 },
  ];
  const sides = 14;
  for (let s = 0; s < stations.length - 1; s++) {
    const a = stations[s], b = stations[s + 1];
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2;
      const n0 = norm3([Math.cos(t0), Math.sin(t0), 0]), n1 = norm3([Math.cos(t1), Math.sin(t1), 0]);
      const p00 = [Math.cos(t0) * a.rx, a.y + Math.sin(t0) * a.ry, a.z];
      const p01 = [Math.cos(t1) * a.rx, a.y + Math.sin(t1) * a.ry, a.z];
      const p11 = [Math.cos(t1) * b.rx, b.y + Math.sin(t1) * b.ry, b.z];
      const p10 = [Math.cos(t0) * b.rx, b.y + Math.sin(t0) * b.ry, b.z];
      const ao0 = Math.sin(t0) < -0.25 ? 0.35 : a.mat, ao1 = Math.sin(t1) < -0.25 ? 0.35 : a.mat;
      const i0 = m.pushVertex(p00, n0, a.col, ao0), i1 = m.pushVertex(p01, n1, a.col, ao1);
      const i2 = m.pushVertex(p11, n1, a.col, ao1), i3 = m.pushVertex(p10, n0, a.col, ao0);
      m.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }

  for (const side of [-1, 1]) {
    m.addBox(side * 0.61, 0.16, -0.35, 0.04, 0.07, 2.75, gold, 0.95);
    m.addBox(side * 0.62, 0.08, -0.35, 0.04, 0.05, 2.75, cream, 0.90);
    m.addBox(side * 0.62, 0.04, -1.78, 0.05, 0.24, 0.42, darkMetal, 0.45);
  }
  for (let c = 0; c < 7; c++) {
    const ang = (c / 7) * Math.PI * 2;
    m.addBeam([Math.cos(ang) * 0.22, 0.08 + Math.sin(ang) * 0.22, -2.22], [Math.cos(ang) * 0.49, 0.08 + Math.sin(ang) * 0.49, -2.22], 0.11, darkMetal, 0.6, 6);
  }

  for (const w of [{ y: -0.18, span: 9.6, chord: 1.52, z: -0.65, dih: 0.05, ao: 0.42 }, { y: 1.38, span: 10.6, chord: 1.62, z: -0.82, dih: 0.02, ao: 0.94 }]) {
    for (const side of [-1, 1]) {
      const ix = side * 0.48, mx = side * (w.span * 0.36), tx = side * (w.span * 0.5);
      const yIn = w.y, yMid = w.y + w.span * 0.36 * w.dih, yTip = w.y + w.span * 0.5 * w.dih;
      m.addBox((ix + mx) * 0.5, (yIn + yMid) * 0.5, w.z, Math.abs(mx - ix), 0.19, w.chord, vermilion, w.ao, 0, 0, side * w.dih);
      m.addBox((mx + tx) * 0.5, (yMid + yTip) * 0.5, w.z, Math.abs(tx - mx), 0.16, w.chord * 0.88, cream, w.ao, 0, 0, side * w.dih);
      m.addBox(side * (w.span * 0.35), (yMid + yIn) * 0.5 + 0.07, w.z, 0.22, 0.06, w.chord * 0.98, gold, 0.95, 0, 0, side * w.dih);
      m.addBox((mx + tx) * 0.5, (yMid + yTip) * 0.5 - 0.01, w.z + w.chord * 0.42, Math.abs(tx - mx) * 0.82, 0.09, 0.28, deepRed, 0.85, 0, 0, side * w.dih);
    }
    if (w.y > 0.5) m.addBox(0, w.y, w.z, 1.15, 0.20, w.chord, vermilion, 0.95);
  }

  for (const sx of [-0.46, 0.46]) {
    m.addBeam([sx, 0.62, -1.22], [sx * 0.92, 1.38, -1.32], 0.044, gold, 0.82, 5);
    m.addBeam([sx, 0.62, -0.35], [sx * 0.92, 1.38, -0.35], 0.044, gold, 0.82, 5);
  }
  for (const side of [-1, 1]) {
    const ox = side * 3.35;
    m.addBeam([ox, -0.02, -1.15], [ox, 1.44, -1.30], 0.055, gold, 0.78, 5);
    m.addBeam([ox, -0.02, -0.22], [ox, 1.44, -0.32], 0.055, gold, 0.78, 5);
    m.addBeam([ox, -0.02, -1.15], [ox, 1.44, -0.32], 0.030, darkMetal, 0.5, 4);
    m.addBeam([side * 0.48, 1.36, -0.82], [ox, -0.02, -0.82], 0.022, [0.16, 0.19, 0.24], 0.45, 4);
    m.addBeam([side * 0.48, -0.14, -0.82], [ox, 1.44, -0.82], 0.022, [0.16, 0.19, 0.24], 0.45, 4);
  }

  m.addBox(0, 0.28, 3.62, 3.35, 0.10, 0.95, vermilion, 0.88);
  m.addBox(0, 0.28, 4.10, 3.20, 0.08, 0.34, cream, 0.84);
  m.addBox(0, 0.96, 3.55, 0.12, 1.28, 0.95, vermilion, 0.90);
  m.addBox(0, 0.96, 4.15, 0.10, 1.22, 0.52, cream, 0.84);
  m.addBox(0, 1.06, 3.55, 0.14, 0.18, 0.76, gold, 0.95);

  for (const side of [-1, 1]) {
    const fx = side * 1.18, fy = -1.38;
    m.addBox(fx, fy, -0.45, 0.54, 0.44, 4.2, hullSilver, 0.65);
    m.addBox(fx, fy + 0.22, -0.45, 0.48, 0.08, 4.1, mahogany, 0.82);
    m.addBox(fx, fy + 0.04, -2.78, 0.32, 0.28, 0.85, vermilion, 0.9, -0.18, 0, 0);
    m.addBox(fx, fy + 0.06, 1.88, 0.28, 0.24, 0.75, hullSilver, 0.7, 0.16, 0, 0);
    m.addBeam([side * 0.45, -0.25, -1.25], [fx, fy + 0.22, -1.45], 0.052, darkMetal, 0.45, 5);
    m.addBeam([side * 0.45, -0.25, 0.25], [fx, fy + 0.22, 0.55], 0.052, darkMetal, 0.45, 5);
    m.addBeam([-1.12, fy + 0.12, -1.1], [1.12, fy + 0.12, -1.1], 0.04, darkMetal, 0.45, 5);
    m.addBeam([-1.12, fy + 0.12, 0.45], [1.12, fy + 0.12, 0.45], 0.04, darkMetal, 0.45, 5);
  }

  m.addBox(0, 0.82, -0.38, 0.72, 0.34, 0.35, canopyGlass, 0.95, 0.45, 0, 0);
  m.addSphere(0, 0.95, 0.12, 0.22, 0.24, 0.24, 8, 6, mahogany, 0.55);
  m.addBox(0, 0.97, -0.08, 0.28, 0.10, 0.10, gold, 0.9);
  m.addBox(0.14, 0.84, 0.62, 0.14, 0.06, 0.95, cream, 0.45, 0.08, 0.15, 0);
  m.addSphere(-5.28, 1.48, -0.82, 0.15, 0.12, 0.15, 6, 4, [1.0, 0.18, 0.14], 2.6);
  m.addSphere(5.28, 1.48, -0.82, 0.15, 0.12, 0.15, 6, 4, [0.16, 1.0, 0.46], 2.6);
  m.addSphere(0, 1.62, 4.18, 0.11, 0.11, 0.11, 6, 4, [1.0, 0.92, 0.72], 2.8);
  return m.toArrays();
}

export function buildPropellerMesh() {
  const m = new MeshBuilder();
  const chrome = [0.88, 0.90, 0.93], wood = [0.44, 0.25, 0.12], tip = [0.95, 0.82, 0.26];
  m.addSphere(0, 0, -0.1, 0.22, 0.22, 0.34, 10, 6, chrome, 0.96);
  for (const dir of [-1, 1]) {
    m.addBox(0, dir * 0.62, 0, 0.17, 1.05, 0.05, wood, 0.75, 0, 0.26 * dir, 0);
    m.addBox(0, dir * 1.18, 0, 0.14, 0.22, 0.04, tip, 0.88, 0, 0.26 * dir, 0);
  }
  return m.toArrays();
}

export function buildPropBlurMesh() {
  const m = new MeshBuilder();
  const segs = 32, rIn = 1.14, rOut = 1.24, ringCol = [0.96, 0.90, 0.76];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
    const alpha = 0.04 + 0.05 * Math.abs(Math.sin(a0 * 2.0));
    const i0 = m.pushVertex([Math.cos(a0) * rIn, Math.sin(a0) * rIn, 0], [0, 0, 1], ringCol, 0.0);
    const i1 = m.pushVertex([Math.cos(a0) * rOut, Math.sin(a0) * rOut, 0], [0, 0, 1], ringCol, alpha);
    const i2 = m.pushVertex([Math.cos(a1) * rOut, Math.sin(a1) * rOut, 0], [0, 0, 1], ringCol, alpha);
    const i3 = m.pushVertex([Math.cos(a1) * rIn, Math.sin(a1) * rIn, 0], [0, 0, 1], ringCol, 0.0);
    m.indices.push(i0, i1, i2, i0, i2, i3);
  }
  return m.toArrays();
}

export function buildCockpitNoseMesh() {
  const m = new MeshBuilder();
  const vermilion = [0.84, 0.11, 0.08], cream = [0.98, 0.94, 0.85], gold = [0.91, 0.72, 0.28];
  const brass = [0.86, 0.68, 0.28], darkMetal = [0.18, 0.20, 0.25], bronze = [0.58, 0.39, 0.21];

  const cowlStations = [
    { z: -0.60, rx: 0.58, ry: 0.54, y: 0.24 },
    { z: -1.10, rx: 0.56, ry: 0.52, y: 0.22 },
    { z: -1.70, rx: 0.50, ry: 0.46, y: 0.20 },
    { z: -2.25, rx: 0.40, ry: 0.38, y: 0.16 },
    { z: -2.46, rx: 0.33, ry: 0.32, y: 0.14 },
  ];
  const segs = 18;
  const cowlColor = (t) => {
    const s = Math.sin(t), c = Math.abs(Math.cos(t));
    if (s > 0.72 && c < 0.24) return cream;
    if (s > 0.66 && c >= 0.24 && c < 0.30) return gold;
    return vermilion;
  };
  for (let s = 0; s < cowlStations.length - 1; s++) {
    const a = cowlStations[s], b = cowlStations[s + 1];
    for (let i = 0; i < segs; i++) {
      const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
      const n0 = norm3([Math.cos(t0), Math.sin(t0), -0.06]), n1 = norm3([Math.cos(t1), Math.sin(t1), -0.06]);
      const p00 = [Math.cos(t0) * a.rx, a.y + Math.sin(t0) * a.ry, a.z];
      const p01 = [Math.cos(t1) * a.rx, a.y + Math.sin(t1) * a.ry, a.z];
      const p11 = [Math.cos(t1) * b.rx, b.y + Math.sin(t1) * b.ry, b.z];
      const p10 = [Math.cos(t0) * b.rx, b.y + Math.sin(t0) * b.ry, b.z];
      const col = cowlColor((t0 + t1) * 0.5);
      const i0 = m.pushVertex(p00, n0, col, 0.90), i1 = m.pushVertex(p01, n1, col, 0.90);
      const i2 = m.pushVertex(p11, n1, col, 0.90), i3 = m.pushVertex(p10, n0, col, 0.90);
      m.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }

  m.addSphere(0, 0.14, -2.50, 0.34, 0.33, 0.08, 14, 6, brass, 0.96);
  m.addSphere(0, 0.14, -2.66, 0.17, 0.17, 0.16, 12, 6, [0.88, 0.90, 0.93], 0.98);
  for (const side of [-1, 1]) {
    m.addBox(side * 0.49, 0.28, -1.65, 0.05, 0.11, 0.44, darkMetal, 0.45);
    m.addBeam([side * 0.44, 0.28, -2.02], [side * 0.56, 0.26, -1.58], 0.038, bronze, 0.80, 6);
    m.addBeam([side * 0.56, 0.26, -1.58], [side * 0.60, 0.20, -1.16], 0.036, bronze, 0.76, 6);
  }

  // Lower wings & outer struts visible out the side windows
  m.addBox(-2.85, -0.26, -0.78, 4.4, 0.12, 1.32, vermilion, 0.90, 0, 0, -0.05);
  m.addBox(2.85, -0.26, -0.78, 4.4, 0.12, 1.32, vermilion, 0.90, 0, 0, 0.05);
  m.addBox(-4.65, -0.18, -0.78, 0.9, 0.11, 1.2, cream, 0.86, 0, 0, -0.05);
  m.addBox(4.65, -0.18, -0.78, 0.9, 0.11, 1.2, cream, 0.86, 0, 0, 0.05);
  m.addBeam([-3.15, -0.22, -0.85], [-3.15, 1.86, -0.85], 0.034, brass, 0.85, 5);
  m.addBeam([3.15, -0.22, -0.85], [3.15, 1.86, -0.85], 0.034, brass, 0.85, 5);
  return m.toArrays();
}

export function buildTerrainMesh() {
  const m = new MeshBuilder();
  const nx = 160, nz = 172, xMin = -920, xMax = 920, zMin = -1420, zMax = 440;
  const dx = (xMax - xMin) / nx, dz = (zMax - zMin) / nz;
  const wf = getWildfireSite();
  const vertIndex = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const heights = new Float32Array((nx + 1) * (nz + 1));

  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      heights[iz * (nx + 1) + ix] = sampleTerrainHeight(xMin + ix * dx, zMin + iz * dz);
    }
  }
  for (let iz = 0; iz <= nz; iz++) {
    const z = zMin + iz * dz;
    for (let ix = 0; ix <= nx; ix++) {
      const idx = iz * (nx + 1) + ix, h = heights[idx];
      if (h < -7.5) continue;
      const x = xMin + ix * dx;
      const n = norm3([sampleTerrainHeight(x - 3, z) - sampleTerrainHeight(x + 3, z), 6.0, sampleTerrainHeight(x, z - 3) - sampleTerrainHeight(x, z + 3)]);
      const slope = 1 - n[1];
      const fireDist = Math.hypot(x - wf.center[0], z - wf.center[2]);
      let col = [0.35, 0.52, 0.27];
      if (h < 2.4) col = [0.91, 0.82, 0.64];
      else if (fireDist < wf.radius * 0.85) col = [0.24, 0.18, 0.14];
      else if (slope > 0.22 || h < 9) col = [0.88, 0.78, 0.61];
      else if (h > 64) col = [0.44, 0.51, 0.31];
      vertIndex[idx] = m.pushVertex([x, h, z], n, col, slope > 0.22 ? 0.15 : 0.85);
    }
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i00 = vertIndex[iz * (nx + 1) + ix], i10 = vertIndex[iz * (nx + 1) + ix + 1];
      const i01 = vertIndex[(iz + 1) * (nx + 1) + ix], i11 = vertIndex[(iz + 1) * (nx + 1) + ix + 1];
      if (i00 >= 0 && i10 >= 0 && i01 >= 0 && i11 >= 0) m.indices.push(i00, i01, i11, i00, i11, i10);
    }
  }
  return m.toArrays();
}

export function buildDistantMountainsMesh() {
  const m = new MeshBuilder();
  const ranges = [
    {
      zBase: -1420, depth: 220,
      colBase: [0.33, 0.44, 0.30], colMid: [0.68, 0.62, 0.50], colPeak: [0.86, 0.80, 0.70],
      peaks: [[-1550, 145, 340, 110], [-920, 198, 255, -90], [-360, 134, 240, 80], [120, 178, 275, -100], [640, 212, 260, 120], [1240, 158, 320, -85], [1760, 175, 290, 95]],
    },
    {
      zBase: -1880, depth: 270,
      colBase: [0.46, 0.49, 0.52], colMid: [0.76, 0.72, 0.65], colPeak: [0.92, 0.87, 0.79],
      peaks: [[-1680, 225, 390, -110], [-1040, 268, 310, 120], [-420, 215, 300, -95], [240, 258, 340, 110], [920, 285, 320, -130], [1540, 232, 370, 100]],
    },
  ];
  const cols = 96, rows = 7, xMin = -2300, xMax = 2300;
  for (const rg of ranges) {
    const sampleH = (x, f) => {
      let y = 24 + Math.sin(x * 0.0018 + rg.zBase * 0.002) * 14 + Math.cos(x * 0.0044) * 8;
      for (const [cx, amp, w, skew] of rg.peaks) {
        const dMain = (x - cx - (1 - f) * skew) / w;
        y += amp * Math.exp(-dMain * dMain);
        const dSpur = (x - (cx + skew * 0.7) - (1 - f) * skew * 1.2) / (w * 0.65);
        y += amp * 0.32 * Math.exp(-dSpur * dSpur) * (1 - f * 0.45);
      }
      return y;
    };
    const grid = [];
    for (let r = 0; r <= rows; r++) {
      const f = r / rows;
      const rowIdx = [];
      for (let c = 0; c <= cols; c++) {
        const x = xMin + (c / cols) * (xMax - xMin);
        const h = sampleH(x, f), hL = sampleH(x - 32, f), hR = sampleH(x + 32, f);
        const hDown = sampleH(x, Math.max(0, f - 0.14));
        const y = -12 + (h + 12) * Math.pow(f, 0.80);
        const z = rg.zBase + (1 - f) * rg.depth;
        const n = norm3([(hL - hR) * 2.4, 24, (h - hDown) * 0.9 + 14]);
        const crestT = Math.max(0, Math.min(1, (h - 175) / 85));
        const lowCol = f < 0.5
          ? [rg.colBase[0] + (rg.colMid[0] - rg.colBase[0]) * (f * 2), rg.colBase[1] + (rg.colMid[1] - rg.colBase[1]) * (f * 2), rg.colBase[2] + (rg.colMid[2] - rg.colBase[2]) * (f * 2)]
          : rg.colMid;
        const col = [
          lowCol[0] + (rg.colPeak[0] - lowCol[0]) * crestT,
          lowCol[1] + (rg.colPeak[1] - lowCol[1]) * crestT,
          lowCol[2] + (rg.colPeak[2] - lowCol[2]) * crestT,
        ];
        rowIdx.push(m.pushVertex([x, y, z], n, col, 0.65));
      }
      grid.push(rowIdx);
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        m.indices.push(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r][c], grid[r + 1][c + 1], grid[r + 1][c]);
      }
    }
  }
  return m.toArrays();
}

export function buildSeaArchMesh() {
  const m = new MeshBuilder();
  const portal = getSeaArchPortal();
  const [cx, , cz] = portal.center;
  const cy = Math.cos(portal.yaw), sy = Math.sin(portal.yaw);
  const toWorld = (lx, y, lz) => [cx + lx * cy + lz * sy, y, cz - lx * sy + lz * cy];
  const segments = 26, spanHalf = 74;
  const rockLight = [0.90, 0.79, 0.61], rockWarm = [0.80, 0.67, 0.50], scrub = [0.38, 0.53, 0.28];

  const ringPts = [];
  for (let i = 0; i <= segments; i++) {
    const t = -1 + (2 * i) / segments, lx = t * spanHalf, archCurve = Math.max(0, 1 - t * t);
    const botY = -4 + Math.pow(archCurve, 0.85) * 52;
    const topY = 57 + Math.sin(t * 11.0) * 3.4 + Math.cos(t * 19.0) * 2.1 + (1 - archCurve) * 11;
    const halfD = 10 + (1 - archCurve) * 8;
    ringPts.push({ fl: toWorld(lx, botY, halfD), bl: toWorld(lx, botY, -halfD), tu: toWorld(lx, topY, halfD * 0.72), tb: toWorld(lx, topY, -halfD * 0.72) });
  }
  for (let i = 0; i < segments; i++) {
    const a = ringPts[i], b = ringPts[i + 1];
    m.addQuad(a.fl, b.fl, b.tu, a.tu, rockLight, 0.10);
    m.addQuad(b.bl, a.bl, a.tb, b.tb, rockLight, 0.10);
    m.addQuad(a.bl, b.bl, b.fl, a.fl, rockWarm, 0.10);
    m.addQuad(a.tu, b.tu, b.tb, a.tb, scrub, 0.78);
  }
  for (const [lx, h, isCypress] of [[-48, 12, true], [-34, 9, false], [32, 9, false], [50, 13, true]]) {
    const t = lx / spanHalf, archCurve = Math.max(0, 1 - t * t);
    const py = 57 + Math.sin(t * 11.0) * 3.4 + Math.cos(t * 19.0) * 2.1 + (1 - archCurve) * 11;
    const [wx, , wz] = toWorld(lx, 0, 0);
    m.addCylinderY(wx, py - 3.5, py + h * 0.5, 0.45, 0.3, 5, [0.40, 0.26, 0.16], 0.5, wz);
    if (isCypress) m.addCylinderY(wx, py + 1.5, py + h * 1.15, 2.2, 0.3, 7, [0.16, 0.36, 0.19], 0.8, wz);
    else m.addCylinderY(wx, py + h * 0.45, py + h * 0.85, 3.8, 4.4, 7, [0.27, 0.46, 0.24], 0.82, wz);
  }
  return m.toArrays();
}

export function buildHarborVillageMesh() {
  const m = new MeshBuilder();
  const lm = getWorldLandmarks();
  const stoneQuay = [0.84, 0.76, 0.64], timber = [0.46, 0.30, 0.17];
  const stucco1 = [0.96, 0.90, 0.79], stucco2 = [0.93, 0.78, 0.58], terracotta = [0.81, 0.34, 0.20], warmWindow = [1.0, 0.80, 0.42];

  // Stone Harbor Quay, Wooden Pier & Floating Mooring Buoy near moored S-24
  m.addBox(lm.harborQuay[0], 1.5, lm.harborQuay[2], 74, 4.5, 42, stoneQuay, 0.25);
  m.addBox(-132, 1.3, -786, 44, 0.9, 8, timber, 0.7);
  for (let px = 0; px < 5; px++) {
    m.addCylinderY(-150 + px * 9, -4, 2.3, 0.45, 0.45, 6, timber, 0.7, -782.5);
    m.addCylinderY(-150 + px * 9, -4, 2.3, 0.45, 0.45, 6, timber, 0.7, -789.5);
  }
  m.addCylinderY(-81.5, -0.3, 0.55, 0.68, 0.55, 8, timber, 0.72, -756.5);
  m.addCylinderY(-81.5, 0.55, 0.75, 0.56, 0.45, 8, [0.88, 0.68, 0.26], 0.90, -756.5);
  m.addBeam([-81.5, 0.55, -756.5], [-85.0, 0.65, -752.8], 0.05, [0.76, 0.66, 0.48], 0.5, 5);

  // 6-Arch Honey-Stone Coastal Aqueduct: ALL 7 pillars grounded deeply into seabed/slope (-10..+23)
  for (let a = 0; a <= 6; a++) {
    const ax = -256 + a * 16, az = -694 - a * 4.5;
    m.addBox(ax, 6.5, az, 4.6, 33, 6.2, stoneQuay, 0.25);
    if (a < 6) {
      m.addBox(ax + 8, 22.0, az - 2.25, 16.4, 4.2, 6.0, stoneQuay, 0.25);
      m.addBox(ax + 8, 19.2, az - 2.25, 9.5, 1.8, 5.4, [0.75, 0.66, 0.54], 0.20);
    }
  }

  const campY = Math.max(8, sampleTerrainHeight(-248, -812));
  m.addBox(-248, campY + 12, -812, 8.5, 26, 8.5, stucco2, 0.75);
  m.addCylinderY(-248, campY + 25, campY + 32, 5.2, 0.3, 4, terracotta, 0.85, -812);

  const villaOffsets = [
    [-206, -792, 13, 11, 10], [-228, -810, 15, 13, 11], [-252, -790, 14, 12, 11], [-222, -764, 13, 10, 10],
    [-274, -830, 17, 14, 12], [-298, -804, 15, 12, 11], [-294, -856, 18, 14, 12], [-328, -832, 16, 14, 12],
    [-254, -854, 14, 11, 11], [-196, -824, 13, 10, 10], [-352, -858, 17, 14, 12], [-324, -778, 15, 12, 11],
    [-264, -744, 13, 10, 10], [-364, -810, 16, 13, 12], [-308, -892, 17, 13, 12], [-240, -886, 15, 12, 11],
    [-212, -736, 12, 10, 9], [-284, -766, 14, 11, 10], [-342, -796, 15, 12, 11], [-272, -876, 15, 12, 11],
    [-238, -722, 13, 11, 10], [-316, -745, 14, 11, 10], [-288, -718, 13, 10, 10],
    [-205, -558, 11, 8, 9], [-174, -562, 10, 7.5, 8], [-220, -578, 12, 8.5, 9],
  ];
  villaOffsets.forEach(([vx, vz, w, h, d], idx) => {
    const gy = Math.max(2.5, sampleTerrainHeight(vx, vz)), wall = idx % 2 === 0 ? stucco1 : stucco2;
    m.addBox(vx, gy + (h - 9) * 0.5, vz, w, h + 9, d, wall, 0.75);
    const eaveY = gy + h, ridgeY = eaveY + 3.8, hw = w * 0.5 + 0.9, hd = d * 0.5 + 0.9;
    m.addQuad([vx - hw, eaveY, vz + hd], [vx + hw, eaveY, vz + hd], [vx + hw, ridgeY, vz], [vx - hw, ridgeY, vz], terracotta, 0.85);
    m.addQuad([vx + hw, eaveY, vz - hd], [vx - hw, eaveY, vz - hd], [vx - hw, ridgeY, vz], [vx + hw, ridgeY, vz], terracotta, 0.85);
    m.addTri([vx - hw, eaveY, vz - hd], [vx - hw, eaveY, vz + hd], [vx - hw, ridgeY, vz], wall, 0.75);
    m.addTri([vx + hw, eaveY, vz + hd], [vx + hw, eaveY, vz - hd], [vx + hw, ridgeY, vz], wall, 0.75);
    m.addBox(vx + w * 0.51, gy + h * 0.52, vz, 0.3, 2.2, 2.2, warmWindow, 2.1);
    m.addBox(vx, gy + h * 0.52, vz + d * 0.51, 2.2, 2.2, 0.3, warmWindow, 2.1);
  });

  m.addBox(-192, 12, -552, 42, 14, 34, stoneQuay, 0.25, 0, 0.3, 0);
  const [lx, ly, lz] = lm.lighthouse, baseY = Math.max(7, ly - 2.0);
  m.addCylinderY(lx, baseY - 4, baseY + 6, 8.2, 7.2, 12, stoneQuay, 0.3, lz);
  m.addCylinderY(lx, baseY + 6, baseY + 15, 5.4, 4.7, 12, stucco1, 0.85, lz);
  m.addCylinderY(lx, baseY + 15, baseY + 23, 4.7, 4.1, 12, [0.86, 0.19, 0.15], 0.88, lz);
  m.addCylinderY(lx, baseY + 23, baseY + 31, 4.1, 3.6, 12, stucco1, 0.85, lz);
  m.addCylinderY(lx, baseY + 31, baseY + 37, 3.6, 3.3, 12, [0.86, 0.19, 0.15], 0.88, lz);
  m.addCylinderY(lx, baseY + 37, baseY + 39, 4.4, 4.4, 12, [0.18, 0.21, 0.25], 0.8, lz);
  m.addCylinderY(lx, baseY + 39, baseY + 45, 3.0, 3.0, 12, [1.0, 0.92, 0.62], 2.5, lz);
  m.addCylinderY(lx, baseY + 45, baseY + 50, 3.5, 0.2, 12, [0.76, 0.25, 0.18], 0.85, lz);
  return m.toArrays();
}

export function buildSailboatsMesh() {
  const m = new MeshBuilder();
  const hullCream = [0.94, 0.90, 0.82], hullWood = [0.54, 0.31, 0.16], sailWhite = [0.98, 0.95, 0.89], mast = [0.42, 0.28, 0.16];
  for (const sb of getSailboats()) {
    const [bx, , bz] = sb.pos, s = sb.scale, cy = Math.cos(sb.yaw), sy = Math.sin(sb.yaw);
    const rot = (x, y, z) => [bx + x * cy + z * sy, y, bz - x * sy + z * cy];
    m.addBox(bx, 0.7 * s, bz, 3.2 * s, 1.4 * s, 9.6 * s, hullCream, 0.82, 0, sb.yaw, 0);
    m.addBox(bx, 1.2 * s, bz, 2.7 * s, 0.4 * s, 8.8 * s, hullWood, 0.72, 0, sb.yaw, 0);
    m.addBeam(rot(0, 1.2 * s, 0), rot(0, 12.5 * s, 0), 0.18 * s, mast, 0.6, 5);
    m.addTri(rot(0, 2.4 * s, -0.4 * s), rot(0, 12.0 * s, 0), rot(0, 2.4 * s, 4.4 * s), sailWhite, 0.85);
    m.addTri(rot(0, 2.4 * s, -0.4 * s), rot(0, 2.4 * s, 4.4 * s), rot(0, 12.0 * s, 0), sailWhite, 0.85);
    m.addTri(rot(0, 2.8 * s, -4.2 * s), rot(0, 10.6 * s, 0), rot(0, 2.8 * s, -0.8 * s), sailWhite, 0.85);
  }
  return m.toArrays();
}

export function buildForestMesh() {
  const m = new MeshBuilder();
  const shades = [[0.16, 0.36, 0.18], [0.22, 0.43, 0.21], [0.28, 0.48, 0.24], [0.19, 0.39, 0.22]];
  const trunk = [0.38, 0.25, 0.15], wf = getWildfireSite();
  for (let i = 0; i < 155; i++) {
    const rx = Math.sin(i * 12.9898) * 43758.5453, rz = Math.sin(i * 78.233) * 19341.123;
    const u = rx - Math.floor(rx), v = rz - Math.floor(rz);
    const tx = i < 82 ? 210 + u * 310 : i < 134 ? -455 + u * 235 : -238 + u * 88;
    const tz = i < 82 ? -780 + v * 320 : i < 134 ? -955 + v * 285 : -592 + v * 84;
    const ty = sampleTerrainHeight(tx, tz);
    if (ty < 7 || ty > 92 || Math.hypot(tx - wf.center[0], tz - wf.center[2]) < 24) continue;
    const col = shades[i % shades.length];
    if (i % 3 === 0) {
      const h = 13 + (i % 5) * 2.2;
      m.addCylinderY(tx, ty - 2.5, ty + h * 0.3, 0.45, 0.3, 5, trunk, 0.5, tz);
      m.addCylinderY(tx, ty + h * 0.2, ty + h * 0.65, 2.4, 1.5, 6, col, 0.82, tz);
      m.addCylinderY(tx, ty + h * 0.58, ty + h * 1.15, 1.6, 0.2, 6, col, 0.82, tz);
    } else {
      const h = 11 + (i % 4) * 2.6;
      m.addCylinderY(tx, ty - 2.5, ty + h * 0.62, 0.6, 0.38, 5, trunk, 0.5, tz);
      m.addCylinderY(tx, ty + h * 0.56, ty + h * 0.80, 3.8, 4.9, 7, col, 0.82, tz);
      m.addCylinderY(tx, ty + h * 0.78, ty + h * 1.02, 4.9, 1.6, 7, col, 0.82, tz);
    }
  }
  return m.toArrays();
}

export function buildBuoyRunwayMesh() {
  const m = new MeshBuilder(), rwy = getHarborRunway(), pairs = 8;
  for (let i = 0; i < pairs; i++) {
    const t = -0.48 + (i / (pairs - 1)) * 0.96, isThreshold = i === 0 || i === pairs - 1;
    const cx = rwy.center[0] + rwy.dir[0] * rwy.length * t, cz = rwy.center[2] + rwy.dir[2] * rwy.length * t;
    for (const side of [-1, 1]) {
      const bx = cx + rwy.right[0] * (rwy.width * 0.5) * side, bz = cz + rwy.right[2] * (rwy.width * 0.5) * side;
      const bodyCol = side < 0 ? [0.90, 0.26, 0.18] : [0.16, 0.62, 0.48];
      const lightCol = isThreshold ? [1.0, 0.88, 0.35] : side < 0 ? [1.0, 0.46, 0.22] : [0.28, 0.98, 0.72];
      m.addCylinderY(bx, -0.4, 1.4, 2.2, 1.8, 8, bodyCol, 0.75, bz);
      m.addCylinderY(bx, 1.4, 3.0, 0.8, 0.6, 6, [0.94, 0.92, 0.88], 0.8, bz);
      m.addSphere(bx, 3.4, bz, 0.85, 0.85, 0.85, 6, 4, lightCol, 2.5);
    }
  }
  const [px, py, pz] = rwy.papiOrigin;
  m.addBox(px, py - 2.0, pz, 22, 4.5, 5, [0.22, 0.24, 0.28], 0.5);
  for (let k = 0; k < 4; k++) {
    m.addSphere(px - 7.5 + k * 5.0, py + 0.6, pz + 1.8, 1.45, 1.45, 1.45, 8, 5, k < 2 ? [1.0, 0.96, 0.86] : [1.0, 0.22, 0.16], 2.6);
  }
  return m.toArrays();
}

export function buildOceanMesh() {
  const m = new MeshBuilder(), n = 96, size = 3400, half = size * 0.5, step = size / n;
  for (let iz = 0; iz <= n; iz++) {
    for (let ix = 0; ix <= n; ix++) m.pushVertex([-half + ix * step, 0, -half - 450 + iz * step], [0, 1, 0], [0.1, 0.5, 0.6], 0);
  }
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const a = iz * (n + 1) + ix, b = a + 1, c = a + n + 1, d = c + 1;
      m.indices.push(a, c, d, a, d, b);
    }
  }
  return m.toArrays();
}

export function buildCloudLayerMesh() {
  const m = new MeshBuilder();
  const cloudSpecs = [
    [-260, 175, -360, 48], [-110, 200, -680, 56], [240, 190, -450, 52], [460, 210, -860, 62],
    [-480, 185, -980, 58], [40, 215, -1180, 66], [-340, 170, -150, 44], [360, 180, -160, 46],
    [90, 195, -540, 42], [-580, 210, -1150, 64], [520, 205, -1120, 60], [-290, 165, -860, 46],
    [195, 175, -960, 52], [-180, 230, -1350, 72], [320, 225, -1380, 68], [-50, 160, -920, 42],
  ];
  cloudSpecs.forEach(([cx, cy, cz, scale], idx) => {
    for (let p = 0; p < 5; p++) {
      const ox = (p - 2) * scale * 0.48, oy = Math.sin(p * 1.4 + idx) * scale * 0.14, oz = Math.cos(p * 1.9 + idx) * scale * 0.28;
      const r = scale * (0.48 + (p === 2 ? 0.25 : 0.08));
      m.addSphere(cx + ox, cy + oy, cz + oz, r * 1.25, r * 0.65, r, 12, 8, [0.98, 0.94, 0.89], 0.92);
    }
  });
  return m.toArrays();
}
