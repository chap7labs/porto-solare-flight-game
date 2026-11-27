import { cross3, norm3, sub3 } from './math3d.js';
import { getHarborRunway, getSailboats, getSeaArchPortal, getWildfireSite, getWorldLandmarks, sampleTerrainHeight } from './world.js';

export class MeshBuilder {
  constructor() { this.positions = []; this.normals = []; this.colors = []; this.mats = []; this.indices = []; }
  pushVertex(p, n, c, mat = 0) {
    const idx = this.positions.length / 3;
    this.positions.push(p[0], p[1], p[2]); this.normals.push(n[0], n[1], n[2]); this.colors.push(c[0], c[1], c[2]); this.mats.push(mat);
    return idx;
  }
  addTri(a, b, c, color, mat = 0, flip = false) {
    const p1 = flip ? c : b, p2 = flip ? b : c, n = norm3(cross3(sub3(p1, a), sub3(p2, a)));
    this.indices.push(this.pushVertex(a, n, color, mat), this.pushVertex(p1, n, color, mat), this.pushVertex(p2, n, color, mat));
  }
  addQuad(a, b, c, d, color, mat = 0) { this.addTri(a, b, c, color, mat); this.addTri(a, c, d, color, mat); }
  addBox(cx, cy, cz, sx, sy, sz, color, mat = 0, rx = 0, ry = 0, rz = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const corners = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]].map(([x, y, z]) => {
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
    const axis = sub3(b, a), len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-4) return;
    const dir = [axis[0] / len, axis[1] / len, axis[2] / len], u = norm3(cross3(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = norm3(cross3(dir, u));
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
      const p00 = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], p01 = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const p11 = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], p10 = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      this.addQuad(p00, p10, p11, p01, color, mat);
      if (r1 > 0.01) this.addTri([cx, y1, cz], p11, p10, color, mat);
      if (r0 > 0.01) this.addTri([cx, y0, cz], p00, p01, color, mat);
    }
  }
  addSphere(cx, cy, cz, rx, ry, rz, segU, segV, color, mat = 0) {
    const pt = (p, t) => [cx + Math.cos(p) * Math.cos(t) * rx, cy + Math.sin(p) * ry, cz + Math.cos(p) * Math.sin(t) * rz];
    for (let v = 0; v < segV; v++) {
      const phi0 = (v / segV) * Math.PI - Math.PI * 0.5, phi1 = ((v + 1) / segV) * Math.PI - Math.PI * 0.5;
      for (let u = 0; u < segU; u++) {
        const th0 = (u / segU) * Math.PI * 2, th1 = ((u + 1) / segU) * Math.PI * 2;
        const a = pt(phi0, th0), b = pt(phi0, th1), c = pt(phi1, th1), d = pt(phi1, th0);
        if (v > 0) this.addTri(a, d, c, color, mat);
        if (v < segV - 1) this.addTri(a, c, b, color, mat);
      }
    }
  }
  toArrays() {
    return { positions: new Float32Array(this.positions), normals: new Float32Array(this.normals), colors: new Float32Array(this.colors), mats: new Float32Array(this.mats), indices: new Uint32Array(this.indices) };
  }
}

export function buildBiplaneSeaplaneMesh() {
  const m = new MeshBuilder();
  const red = [0.88, 0.16, 0.12], deepRed = [0.64, 0.10, 0.08], cream = [0.96, 0.91, 0.80];
  const gold = [0.91, 0.72, 0.28], dark = [0.20, 0.23, 0.28], mahog = [0.50, 0.27, 0.14], silver = [0.80, 0.83, 0.86];

  const stations = [
    [-2.45, 0.42, 0.42, 0.08, gold, 0.96], [-2.14, 0.60, 0.60, 0.08, red, 0.92],
    [-1.45, 0.64, 0.66, 0.10, red, 0.92], [-0.45, 0.62, 0.66, 0.10, red, 0.90],
    [0.65, 0.54, 0.60, 0.08, cream, 0.85], [1.95, 0.36, 0.45, 0.12, red, 0.90],
    [3.35, 0.16, 0.26, 0.16, red, 0.88], [4.15, 0.05, 0.14, 0.18, cream, 0.85],
  ];
  const sides = 14;
  for (let s = 0; s < stations.length - 1; s++) {
    const [za, rxa, rya, ya, col, mat] = stations[s], [zb, rxb, ryb, yb] = stations[s + 1];
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2;
      const n0 = norm3([Math.cos(t0), Math.sin(t0), 0]), n1 = norm3([Math.cos(t1), Math.sin(t1), 0]);
      const ao0 = Math.sin(t0) < -0.25 ? 0.35 : mat, ao1 = Math.sin(t1) < -0.25 ? 0.35 : mat;
      const i0 = m.pushVertex([Math.cos(t0) * rxa, ya + Math.sin(t0) * rya, za], n0, col, ao0);
      const i1 = m.pushVertex([Math.cos(t1) * rxa, ya + Math.sin(t1) * rya, za], n1, col, ao1);
      const i2 = m.pushVertex([Math.cos(t1) * rxb, yb + Math.sin(t1) * ryb, zb], n1, col, ao1);
      const i3 = m.pushVertex([Math.cos(t0) * rxb, yb + Math.sin(t0) * ryb, zb], n0, col, ao0);
      m.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }

  for (const s of [-1, 1]) {
    m.addBox(s * 0.61, 0.16, -0.35, 0.04, 0.07, 2.75, gold, 0.95);
    m.addBox(s * 0.62, 0.08, -0.35, 0.04, 0.05, 2.75, cream, 0.90);
    m.addBox(s * 0.62, 0.04, -1.78, 0.05, 0.24, 0.42, dark, 0.45);
  }
  for (let c = 0; c < 7; c++) {
    const a = (c / 7) * Math.PI * 2;
    m.addBeam([Math.cos(a) * 0.22, 0.08 + Math.sin(a) * 0.22, -2.22], [Math.cos(a) * 0.49, 0.08 + Math.sin(a) * 0.49, -2.22], 0.11, dark, 0.6, 6);
  }

  for (const w of [{ y: -0.18, span: 9.6, chord: 1.52, z: -0.65, dih: 0.05, ao: 0.42 }, { y: 1.38, span: 10.6, chord: 1.62, z: -0.82, dih: 0.02, ao: 0.94 }]) {
    for (const s of [-1, 1]) {
      const ix = s * 0.48, mx = s * (w.span * 0.36), tx = s * (w.span * 0.5);
      const yIn = w.y, yMid = w.y + w.span * 0.36 * w.dih, yTip = w.y + w.span * 0.5 * w.dih;
      m.addBox((ix + mx) * 0.5, (yIn + yMid) * 0.5, w.z, Math.abs(mx - ix), 0.19, w.chord, red, w.ao, 0, 0, s * w.dih);
      m.addBox((mx + tx) * 0.5, (yMid + yTip) * 0.5, w.z, Math.abs(tx - mx), 0.16, w.chord * 0.88, cream, w.ao, 0, 0, s * w.dih);
      m.addBox(s * (w.span * 0.35), (yMid + yIn) * 0.5 + 0.07, w.z, 0.22, 0.06, w.chord * 0.98, gold, 0.95, 0, 0, s * w.dih);
      m.addBox((mx + tx) * 0.5, (yMid + yTip) * 0.5 - 0.01, w.z + w.chord * 0.42, Math.abs(tx - mx) * 0.82, 0.09, 0.28, deepRed, 0.85, 0, 0, s * w.dih);
    }
    if (w.y > 0.5) m.addBox(0, w.y, w.z, 1.15, 0.20, w.chord, red, 0.95);
  }

  for (const sx of [-0.46, 0.46]) {
    m.addBeam([sx, 0.62, -1.22], [sx * 0.92, 1.38, -1.32], 0.044, gold, 0.82, 5);
    m.addBeam([sx, 0.62, -0.35], [sx * 0.92, 1.38, -0.35], 0.044, gold, 0.82, 5);
  }
  for (const s of [-1, 1]) {
    const ox = s * 3.35;
    m.addBeam([ox, -0.02, -1.15], [ox, 1.44, -1.30], 0.055, gold, 0.78, 5);
    m.addBeam([ox, -0.02, -0.22], [ox, 1.44, -0.32], 0.055, gold, 0.78, 5);
    m.addBeam([ox, -0.02, -1.15], [ox, 1.44, -0.32], 0.030, dark, 0.5, 4);
    m.addBeam([s * 0.48, 1.36, -0.82], [ox, -0.02, -0.82], 0.030, [0.12, 0.15, 0.20], 0.45, 4);
    m.addBeam([s * 0.48, -0.14, -0.82], [ox, 1.44, -0.82], 0.030, [0.12, 0.15, 0.20], 0.45, 4);
  }

  m.addBox(0, 0.28, 3.62, 3.35, 0.10, 0.95, red, 0.88);
  m.addBox(0, 0.28, 4.10, 3.20, 0.08, 0.34, cream, 0.84);
  m.addBox(0, 0.96, 3.55, 0.12, 1.28, 0.95, red, 0.90);
  m.addBox(0, 0.96, 4.15, 0.10, 1.22, 0.52, cream, 0.84);
  m.addBox(0, 1.06, 3.55, 0.14, 0.18, 0.76, gold, 0.95);

  for (const s of [-1, 1]) {
    const fx = s * 1.18, fy = -1.38;
    m.addBox(fx, fy, -0.45, 0.54, 0.44, 4.2, silver, 0.65);
    m.addBox(fx, fy + 0.22, -0.45, 0.48, 0.08, 4.1, mahog, 0.82);
    m.addBox(fx, fy + 0.04, -2.78, 0.32, 0.28, 0.85, red, 0.9, -0.18, 0, 0);
    m.addBox(fx, fy + 0.06, 1.88, 0.28, 0.24, 0.75, silver, 0.7, 0.16, 0, 0);
    m.addBeam([s * 0.45, -0.25, -1.25], [fx, fy + 0.22, -1.45], 0.052, dark, 0.45, 5);
    m.addBeam([s * 0.45, -0.25, 0.25], [fx, fy + 0.22, 0.55], 0.052, dark, 0.45, 5);
    m.addBeam([-1.12, fy + 0.12, -1.1], [1.12, fy + 0.12, -1.1], 0.04, dark, 0.45, 5);
    m.addBeam([-1.12, fy + 0.12, 0.45], [1.12, fy + 0.12, 0.45], 0.04, dark, 0.45, 5);
  }

  m.addBox(0, 0.82, -0.38, 0.72, 0.34, 0.35, [0.22, 0.44, 0.62], 0.95, 0.45, 0, 0);
  m.addSphere(0, 0.95, 0.12, 0.22, 0.24, 0.24, 8, 6, mahog, 0.55);
  m.addBox(0, 0.97, -0.08, 0.28, 0.10, 0.10, gold, 0.9);
  m.addBox(0.14, 0.84, 0.62, 0.14, 0.06, 0.95, cream, 0.45, 0.08, 0.15, 0);
  m.addSphere(-5.28, 1.48, -0.82, 0.15, 0.12, 0.15, 6, 4, [1.0, 0.18, 0.14], 2.6);
  m.addSphere(5.28, 1.48, -0.82, 0.15, 0.12, 0.15, 6, 4, [0.16, 1.0, 0.46], 2.6);
  m.addSphere(0, 1.62, 4.18, 0.11, 0.11, 0.11, 6, 4, [1.0, 0.92, 0.72], 2.8);
  return m.toArrays();
}

export function buildPropellerMesh() {
  const m = new MeshBuilder();
  m.addSphere(0, 0, -0.1, 0.26, 0.26, 0.40, 10, 6, [0.97, 0.99, 1.0], 0.99);
  for (const dir of [-1, 1]) {
    m.addBox(0, dir * 0.62, 0, 0.17, 1.05, 0.05, [0.44, 0.25, 0.12], 0.75, 0, 0.26 * dir, 0);
    m.addBox(0, dir * 1.18, 0, 0.14, 0.22, 0.04, [0.95, 0.82, 0.26], 0.88, 0, 0.26 * dir, 0);
  }
  return m.toArrays();
}

export function buildPropBlurMesh() {
  const m = new MeshBuilder(), segs = 36;
  const bands = [[0.24, 0.92, [0.92, 0.90, 0.86], 0.22], [0.92, 1.24, [0.97, 0.95, 0.88], 0.32], [1.24, 1.42, [1.0, 0.90, 0.46], 0.40]];
  for (const [rIn, rOut, col, baseA] of bands) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const streak = 0.42 + 0.58 * Math.abs(Math.sin(a0 * 2.0));
      const a = baseA * streak;
      const i0 = m.pushVertex([Math.cos(a0) * rIn, Math.sin(a0) * rIn, 0], [0, 0, 1], col, a * 0.45);
      const i1 = m.pushVertex([Math.cos(a0) * rOut, Math.sin(a0) * rOut, 0], [0, 0, 1], col, a);
      const i2 = m.pushVertex([Math.cos(a1) * rOut, Math.sin(a1) * rOut, 0], [0, 0, 1], col, a);
      const i3 = m.pushVertex([Math.cos(a1) * rIn, Math.sin(a1) * rIn, 0], [0, 0, 1], col, a * 0.45);
      m.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }
  return m.toArrays();
}

export function buildCockpitNoseMesh() {
  const m = new MeshBuilder();
  const red = [0.84, 0.11, 0.08], cream = [0.98, 0.94, 0.85], gold = [0.91, 0.72, 0.28];
  const stations = [[-0.60, 0.58, 0.54, 0.24], [-1.10, 0.56, 0.52, 0.22], [-1.70, 0.50, 0.46, 0.20], [-2.25, 0.40, 0.38, 0.16], [-2.46, 0.33, 0.32, 0.14]];
  const segs = 18;
  const cowlCol = (t) => {
    const s = Math.sin(t), c = Math.abs(Math.cos(t));
    return s > 0.72 && c < 0.24 ? cream : s > 0.66 && c >= 0.24 && c < 0.30 ? gold : red;
  };
  for (let s = 0; s < stations.length - 1; s++) {
    const [za, rxa, rya, ya] = stations[s], [zb, rxb, ryb, yb] = stations[s + 1];
    for (let i = 0; i < segs; i++) {
      const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
      const n0 = norm3([Math.cos(t0), Math.sin(t0), -0.06]), n1 = norm3([Math.cos(t1), Math.sin(t1), -0.06]), col = cowlCol((t0 + t1) * 0.5);
      const i0 = m.pushVertex([Math.cos(t0) * rxa, ya + Math.sin(t0) * rya, za], n0, col, 0.90);
      const i1 = m.pushVertex([Math.cos(t1) * rxa, ya + Math.sin(t1) * rya, za], n1, col, 0.90);
      const i2 = m.pushVertex([Math.cos(t1) * rxb, yb + Math.sin(t1) * ryb, zb], n1, col, 0.90);
      const i3 = m.pushVertex([Math.cos(t0) * rxb, yb + Math.sin(t0) * ryb, zb], n0, col, 0.90);
      m.indices.push(i0, i1, i2, i0, i2, i3);
    }
  }
  m.addSphere(0, 0.14, -2.50, 0.34, 0.33, 0.08, 14, 6, [0.86, 0.68, 0.28], 0.96);
  m.addSphere(0, 0.14, -2.66, 0.17, 0.17, 0.16, 12, 6, [0.88, 0.90, 0.93], 0.98);
  for (const s of [-1, 1]) {
    m.addBox(s * 0.49, 0.28, -1.65, 0.05, 0.11, 0.44, [0.18, 0.20, 0.25], 0.45);
    m.addBeam([s * 0.44, 0.28, -2.02], [s * 0.56, 0.26, -1.58], 0.038, [0.58, 0.39, 0.21], 0.80, 6);
    m.addBeam([s * 0.56, 0.26, -1.58], [s * 0.60, 0.20, -1.16], 0.036, [0.58, 0.39, 0.21], 0.76, 6);
    m.addBox(s * 2.85, -0.26, -0.78, 4.4, 0.12, 1.32, red, 0.90, 0, 0, s * 0.05);
    m.addBox(s * 4.65, -0.18, -0.78, 0.9, 0.11, 1.2, cream, 0.86, 0, 0, s * 0.05);
    m.addBeam([s * 3.15, -0.22, -0.85], [s * 3.15, 1.86, -0.85], 0.034, gold, 0.85, 5);
  }
  return m.toArrays();
}

export function buildTerrainMesh() {
  const m = new MeshBuilder(), nx = 160, nz = 172, xMin = -920, xMax = 920, zMin = -1420, zMax = 440, dx = (xMax - xMin) / nx, dz = (zMax - zMin) / nz;
  const wf = getWildfireSite(), vertIndex = new Int32Array((nx + 1) * (nz + 1)).fill(-1), heights = new Float32Array((nx + 1) * (nz + 1));
  for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) heights[iz * (nx + 1) + ix] = sampleTerrainHeight(xMin + ix * dx, zMin + iz * dz);
  for (let iz = 0; iz <= nz; iz++) {
    const z = zMin + iz * dz;
    for (let ix = 0; ix <= nx; ix++) {
      const idx = iz * (nx + 1) + ix, h = heights[idx];
      if (h < -7.5) continue;
      const x = xMin + ix * dx, n = norm3([sampleTerrainHeight(x - 3, z) - sampleTerrainHeight(x + 3, z), 6.0, sampleTerrainHeight(x, z - 3) - sampleTerrainHeight(x, z + 3)]);
      const slope = 1 - n[1], fireDist = Math.hypot(x - wf.center[0], z - wf.center[2]);
      const col = h < 2.4 ? [0.91, 0.82, 0.64] : fireDist < wf.radius * 0.85 ? [0.24, 0.18, 0.14] : slope > 0.22 || h < 9 ? [0.88, 0.78, 0.61] : h > 64 ? [0.44, 0.51, 0.31] : [0.35, 0.52, 0.27];
      vertIndex[idx] = m.pushVertex([x, h, z], n, col, slope > 0.22 ? 0.15 : 0.85);
    }
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const i00 = vertIndex[iz * (nx + 1) + ix], i10 = vertIndex[iz * (nx + 1) + ix + 1], i01 = vertIndex[(iz + 1) * (nx + 1) + ix], i11 = vertIndex[(iz + 1) * (nx + 1) + ix + 1];
    if (i00 >= 0 && i10 >= 0 && i01 >= 0 && i11 >= 0) m.indices.push(i00, i01, i11, i00, i11, i10);
  }
  return m.toArrays();
}

export function buildDistantMountainsMesh() {
  const m = new MeshBuilder();
  const ranges = [
    { zB: -1420, d: 220, c0: [0.33, 0.44, 0.30], c1: [0.68, 0.62, 0.50], c2: [0.86, 0.80, 0.70], p: [[-1550, 145, 340, 110], [-920, 198, 255, -90], [-360, 134, 240, 80], [120, 178, 275, -100], [640, 212, 260, 120], [1240, 158, 320, -85], [1760, 175, 290, 95]] },
    { zB: -1880, d: 270, c0: [0.46, 0.49, 0.52], c1: [0.76, 0.72, 0.65], c2: [0.92, 0.87, 0.79], p: [[-1680, 225, 390, -110], [-1040, 268, 310, 120], [-420, 215, 300, -95], [240, 258, 340, 110], [920, 285, 320, -130], [1540, 232, 370, 100]] },
  ];
  const cols = 128, rows = 7, xMin = -2300, xMax = 2300;
  for (const rg of ranges) {
    const sampleH = (x, f) => {
      let y = 22 + Math.abs(Math.sin(x * 0.0024 + rg.zB * 0.002)) * 22 + Math.abs(Math.cos(x * 0.0068 - f * 1.4)) * 12;
      for (const [cx, amp, w, sk] of rg.p) {
        const dM = Math.abs(x - cx - (1 - f) * sk) / w, dS = Math.abs(x - (cx + sk * 0.72) - (1 - f) * sk * 1.15) / (w * 0.62);
        y += amp / (1 + Math.pow(dM, 1.55) * 2.1) + (amp * 0.34 / (1 + Math.pow(dS, 1.5) * 2.4)) * (1 - f * 0.42);
      }
      return y;
    };
    const grid = [];
    for (let r = 0; r <= rows; r++) {
      const f = r / rows, rowIdx = [];
      for (let c = 0; c <= cols; c++) {
        const x = xMin + (c / cols) * (xMax - xMin), h = sampleH(x, f), hL = sampleH(x - 32, f), hR = sampleH(x + 32, f), hD = sampleH(x, Math.max(0, f - 0.14));
        const y = -12 + (h + 12) * Math.pow(f, 0.80), z = rg.zB + (1 - f) * rg.d, n = norm3([(hL - hR) * 2.4, 24, (h - hD) * 0.9 + 14]);
        const ct = Math.max(0, Math.min(1, (h - 175) / 85)), lc = f < 0.5 ? rg.c0.map((v, k) => v + (rg.c1[k] - v) * f * 2) : rg.c1;
        rowIdx.push(m.pushVertex([x, y, z], n, lc.map((v, k) => v + (rg.c2[k] - v) * ct), 0.65));
      }
      grid.push(rowIdx);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m.indices.push(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r][c], grid[r + 1][c + 1], grid[r + 1][c]);
  }
  return m.toArrays();
}

export function buildSeaArchMesh() {
  const m = new MeshBuilder(), portal = getSeaArchPortal(), [cx, , cz] = portal.center, cy = Math.cos(portal.yaw), sy = Math.sin(portal.yaw);
  const toW = (lx, y, lz) => [cx + lx * cy + lz * sy, y, cz - lx * sy + lz * cy];
  const segs = 26, spanH = 74, ringPts = [];
  for (let i = 0; i <= segs; i++) {
    const t = -1 + (2 * i) / segs, lx = t * spanH, ac = Math.max(0, 1 - t * t), botY = -4 + Math.pow(ac, 0.85) * 52, topY = 57 + Math.sin(t * 11) * 3.4 + Math.cos(t * 19) * 2.1 + (1 - ac) * 11, hd = 10 + (1 - ac) * 8;
    ringPts.push({ fl: toW(lx, botY, hd), bl: toW(lx, botY, -hd), tu: toW(lx, topY, hd * 0.72), tb: toW(lx, topY, -hd * 0.72) });
  }
  for (let i = 0; i < segs; i++) {
    const a = ringPts[i], b = ringPts[i + 1];
    m.addQuad(a.fl, b.fl, b.tu, a.tu, [0.90, 0.79, 0.61], 0.10);
    m.addQuad(b.bl, a.bl, a.tb, b.tb, [0.90, 0.79, 0.61], 0.10);
    m.addQuad(a.bl, b.bl, b.fl, a.fl, [0.80, 0.67, 0.50], 0.10);
    m.addQuad(a.tu, b.tu, b.tb, a.tb, [0.38, 0.53, 0.28], 0.78);
  }
  for (const [lx, h, cyP] of [[-48, 12, true], [-34, 9, false], [32, 9, false], [50, 13, true]]) {
    const t = lx / spanH, py = 57 + Math.sin(t * 11) * 3.4 + Math.cos(t * 19) * 2.1 + (1 - Math.max(0, 1 - t * t)) * 11, [wx, , wz] = toW(lx, 0, 0);
    m.addCylinderY(wx, py - 3.5, py + h * 0.5, 0.45, 0.3, 5, [0.40, 0.26, 0.16], 0.5, wz);
    if (cyP) m.addCylinderY(wx, py + 1.5, py + h * 1.15, 2.2, 0.3, 7, [0.16, 0.36, 0.19], 0.8, wz);
    else m.addCylinderY(wx, py + h * 0.45, py + h * 0.85, 3.8, 4.4, 7, [0.27, 0.46, 0.24], 0.82, wz);
  }
  return m.toArrays();
}

export function buildHarborVillageMesh() {
  const m = new MeshBuilder(), lm = getWorldLandmarks();
  const stone = [0.84, 0.76, 0.64], timber = [0.46, 0.30, 0.17], s1 = [0.96, 0.90, 0.79], s2 = [0.93, 0.78, 0.58], terra = [0.81, 0.34, 0.20], win = [1.0, 0.80, 0.42];

  m.addBox(lm.harborQuay[0], 1.5, lm.harborQuay[2], 74, 4.5, 42, stone, 0.25);
  m.addBox(-132, 1.3, -786, 44, 0.9, 8, timber, 0.7);
  for (let px = 0; px < 5; px++) {
    m.addCylinderY(-150 + px * 9, -4, 2.3, 0.45, 0.45, 6, timber, 0.7, -782.5);
    m.addCylinderY(-150 + px * 9, -4, 2.3, 0.45, 0.45, 6, timber, 0.7, -789.5);
  }
  m.addCylinderY(-81.5, -0.3, 0.55, 0.68, 0.55, 8, timber, 0.72, -756.5);
  m.addCylinderY(-81.5, 0.55, 0.75, 0.56, 0.45, 8, [0.88, 0.68, 0.26], 0.90, -756.5);
  m.addBeam([-81.5, 0.55, -756.5], [-85.0, 0.65, -752.8], 0.05, [0.76, 0.66, 0.48], 0.5, 5);

  for (let a = 0; a <= 6; a++) {
    const ax = -256 + a * 16, az = -694 - a * 4.5;
    m.addBox(ax, 6.5, az, 4.6, 33, 6.2, stone, 0.25);
    if (a < 6) { m.addBox(ax + 8, 22.0, az - 2.25, 16.4, 4.2, 6.0, stone, 0.25); m.addBox(ax + 8, 19.2, az - 2.25, 9.5, 1.8, 5.4, [0.75, 0.66, 0.54], 0.20); }
  }
  const campY = Math.max(8, sampleTerrainHeight(-248, -812));
  m.addBox(-248, campY + 12, -812, 8.5, 26, 8.5, s2, 0.75);
  m.addCylinderY(-248, campY + 25, campY + 32, 5.2, 0.3, 4, terra, 0.85, -812);

  const villas = [
    [-206,-792,13,11,10],[-228,-810,15,13,11],[-252,-790,14,12,11],[-222,-764,13,10,10],[-274,-830,17,14,12],[-298,-804,15,12,11],[-294,-856,18,14,12],[-328,-832,16,14,12],[-254,-854,14,11,11],
    [-196,-824,13,10,10],[-352,-858,17,14,12],[-324,-778,15,12,11],[-264,-744,13,10,10],[-364,-810,16,13,12],[-308,-892,17,13,12],[-240,-886,15,12,11],[-212,-736,12,10,9],[-284,-766,14,11,10],
    [-342,-796,15,12,11],[-272,-876,15,12,11],[-238,-722,13,11,10],[-316,-745,14,11,10],[-288,-718,13,10,10],[-205,-558,11,8,9],[-174,-562,10,7.5,8],[-220,-578,12,8.5,9],
  ];
  villas.forEach(([vx, vz, w, h, d], idx) => {
    const gy = Math.max(2.5, sampleTerrainHeight(vx, vz)), wall = idx % 2 === 0 ? s1 : s2, eY = gy + h, rY = eY + 3.8, hw = w * 0.5 + 0.9, hd = d * 0.5 + 0.9;
    m.addBox(vx, gy + (h - 9) * 0.5, vz, w, h + 9, d, wall, 0.75);
    m.addQuad([vx - hw, eY, vz + hd], [vx + hw, eY, vz + hd], [vx + hw, rY, vz], [vx - hw, rY, vz], terra, 0.85);
    m.addQuad([vx + hw, eY, vz - hd], [vx - hw, eY, vz - hd], [vx - hw, rY, vz], [vx + hw, rY, vz], terra, 0.85);
    m.addTri([vx - hw, eY, vz - hd], [vx - hw, eY, vz + hd], [vx - hw, rY, vz], wall, 0.75);
    m.addTri([vx + hw, eY, vz + hd], [vx + hw, eY, vz - hd], [vx + hw, rY, vz], wall, 0.75);
    m.addBox(vx + w * 0.51, gy + h * 0.52, vz, 0.3, 2.2, 2.2, win, 2.1); m.addBox(vx, gy + h * 0.52, vz + d * 0.51, 2.2, 2.2, 0.3, win, 2.1);
  });

  m.addBox(-192, 12, -552, 42, 14, 34, stone, 0.25, 0, 0.3, 0);
  const [lx, ly, lz] = lm.lighthouse, baseY = Math.max(7, ly - 2.0), red = [0.86, 0.19, 0.15];
  for (const [y0, y1, r0, r1, col, mat] of [[-4,6,8.2,7.2,stone,0.3],[6,15,5.4,4.7,s1,0.85],[15,23,4.7,4.1,red,0.88],[23,31,4.1,3.6,s1,0.85],[31,37,3.6,3.3,red,0.88],[37,39,4.4,4.4,[0.18,0.21,0.25],0.8],[39,45,3.0,3.0,[1.0,0.92,0.62],2.5],[45,50,3.5,0.2,[0.76,0.25,0.18],0.85]]) {
    m.addCylinderY(lx, baseY + y0, baseY + y1, r0, r1, 12, col, mat, lz);
  }
  return m.toArrays();
}

export function buildSailboatsMesh() {
  const m = new MeshBuilder(), sail = [0.98, 0.95, 0.89];
  for (const sb of getSailboats()) {
    const [bx, , bz] = sb.pos, s = sb.scale, cy = Math.cos(sb.yaw), sy = Math.sin(sb.yaw), rot = (x, y, z) => [bx + x * cy + z * sy, y, bz - x * sy + z * cy];
    m.addBox(bx, 0.7 * s, bz, 3.2 * s, 1.4 * s, 9.6 * s, [0.94, 0.90, 0.82], 0.82, 0, sb.yaw, 0);
    m.addBox(bx, 1.2 * s, bz, 2.7 * s, 0.4 * s, 8.8 * s, [0.54, 0.31, 0.16], 0.72, 0, sb.yaw, 0);
    m.addBeam(rot(0, 1.2 * s, 0), rot(0, 12.5 * s, 0), 0.18 * s, [0.42, 0.28, 0.16], 0.6, 5);
    m.addTri(rot(0, 2.4 * s, -0.4 * s), rot(0, 12.0 * s, 0), rot(0, 2.4 * s, 4.4 * s), sail, 0.85);
    m.addTri(rot(0, 2.4 * s, -0.4 * s), rot(0, 2.4 * s, 4.4 * s), rot(0, 12.0 * s, 0), sail, 0.85);
    m.addTri(rot(0, 2.8 * s, -4.2 * s), rot(0, 10.6 * s, 0), rot(0, 2.8 * s, -0.8 * s), sail, 0.85);
  }
  return m.toArrays();
}

export function buildForestMesh() {
  const m = new MeshBuilder(), shades = [[0.16, 0.36, 0.18], [0.22, 0.43, 0.21], [0.28, 0.48, 0.24], [0.19, 0.39, 0.22]], trunk = [0.38, 0.25, 0.15], wf = getWildfireSite();
  for (let i = 0; i < 185; i++) {
    const rx = Math.sin(i * 12.9898) * 43758.5453, rz = Math.sin(i * 78.233) * 19341.123, u = rx - Math.floor(rx), v = rz - Math.floor(rz);
    const tx = i < 95 ? 210 + u * 310 : i < 155 ? -455 + u * 235 : -245 + u * 96, tz = i < 95 ? -780 + v * 320 : i < 155 ? -955 + v * 285 : -645 + v * 125, ty = sampleTerrainHeight(tx, tz);
    if (ty < 7 || ty > 92 || Math.hypot(tx - wf.center[0], tz - wf.center[2]) < 24) continue;
    const col = shades[i % shades.length];
    if (i % 3 === 0) {
      const h = 13 + (i % 5) * 2.2;
      m.addCylinderY(tx, ty - 2.5, ty + h * 0.3, 0.45, 0.3, 5, trunk, 0.5, tz); m.addCylinderY(tx, ty + h * 0.2, ty + h * 0.65, 2.4, 1.5, 6, col, 0.82, tz); m.addCylinderY(tx, ty + h * 0.58, ty + h * 1.15, 1.6, 0.2, 6, col, 0.82, tz);
    } else {
      const h = 11 + (i % 4) * 2.6;
      m.addCylinderY(tx, ty - 2.5, ty + h * 0.62, 0.6, 0.38, 5, trunk, 0.5, tz); m.addCylinderY(tx, ty + h * 0.56, ty + h * 0.80, 3.8, 4.9, 7, col, 0.82, tz); m.addCylinderY(tx, ty + h * 0.78, ty + h * 1.02, 4.9, 1.6, 7, col, 0.82, tz);
    }
  }
  return m.toArrays();
}

export function buildBuoyRunwayMesh() {
  const m = new MeshBuilder(), rwy = getHarborRunway(), pairs = 8;
  for (let i = 0; i < pairs; i++) {
    const t = -0.48 + (i / (pairs - 1)) * 0.96, isTh = i === 0 || i === pairs - 1, cx = rwy.center[0] + rwy.dir[0] * rwy.length * t, cz = rwy.center[2] + rwy.dir[2] * rwy.length * t;
    for (const s of [-1, 1]) {
      const bx = cx + rwy.right[0] * (rwy.width * 0.5) * s, bz = cz + rwy.right[2] * (rwy.width * 0.5) * s;
      m.addCylinderY(bx, -0.4, 1.4, 2.2, 1.8, 8, s < 0 ? [0.90, 0.26, 0.18] : [0.16, 0.62, 0.48], 0.75, bz);
      m.addCylinderY(bx, 1.4, 3.0, 0.8, 0.6, 6, [0.94, 0.92, 0.88], 0.8, bz);
      m.addSphere(bx, 3.4, bz, 0.85, 0.85, 0.85, 6, 4, isTh ? [1.0, 0.88, 0.35] : s < 0 ? [1.0, 0.46, 0.22] : [0.28, 0.98, 0.72], 2.5);
    }
  }
  const [px, py, pz] = rwy.papiOrigin;
  m.addBox(px, py - 2.0, pz, 22, 4.5, 5, [0.22, 0.24, 0.28], 0.5);
  for (let k = 0; k < 4; k++) m.addSphere(px - 7.5 + k * 5.0, py + 0.6, pz + 1.8, 1.45, 1.45, 1.45, 8, 5, k < 2 ? [1.0, 0.96, 0.86] : [1.0, 0.22, 0.16], 2.6);
  return m.toArrays();
}

export function buildOceanMesh() {
  const m = new MeshBuilder(), n = 96, size = 3400, half = size * 0.5, step = size / n;
  for (let iz = 0; iz <= n; iz++) for (let ix = 0; ix <= n; ix++) m.pushVertex([-half + ix * step, 0, -half - 450 + iz * step], [0, 1, 0], [0.1, 0.5, 0.6], 0);
  for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) { const a = iz * (n + 1) + ix, b = a + 1, c = a + n + 1, d = c + 1; m.indices.push(a, c, d, a, d, b); }
  return m.toArrays();
}

export function buildCloudLayerMesh() {
  const m = new MeshBuilder(), specs = [[-260,175,-360,48],[-110,200,-680,56],[240,190,-450,52],[460,210,-860,62],[-480,185,-980,58],[40,215,-1180,66],[-340,170,-150,44],[360,180,-160,46],[90,195,-540,42],[-580,210,-1150,64],[520,205,-1120,60],[-290,165,-860,46],[195,175,-960,52],[-180,230,-1350,72],[320,225,-1380,68],[-50,160,-920,42]];
  specs.forEach(([cx, cy, cz, sc], idx) => { for (let p = 0; p < 5; p++) { const r = sc * (0.48 + (p === 2 ? 0.25 : 0.08)); m.addSphere(cx + (p - 2) * sc * 0.48, cy + Math.sin(p * 1.4 + idx) * sc * 0.14, cz + Math.cos(p * 1.9 + idx) * sc * 0.28, r * 1.25, r * 0.65, r, 12, 8, [0.98, 0.94, 0.89], 0.92); } });
  return m.toArrays();
}
