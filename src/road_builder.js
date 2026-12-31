import * as THREE from 'three';

/**
 * Builds a flat asphalt ribbon mesh along a real-world OSM polyline [[x, z], ...].
 * Keeps exact geographic alignment, angles, and metric width.
 */
export function buildRoadRibbon(points, width, y, material, uvScale = 0.12) {
  if (points.length < 2) return null;
  const half = width * 0.5;
  const positions = [];
  const uvs = [];
  const indices = [];
  let accLen = 0;

  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];

    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;

    // Perpendicular right vector in XZ plane
    const nx = -tz;
    const nz = tx;

    if (i > 0) {
      accLen += Math.hypot(x - prev[0], z - prev[1]);
    }

    positions.push(x + nx * half, y, z + nz * half);
    positions.push(x - nx * half, y, z - nz * half);
    uvs.push(0, accLen * uvScale);
    uvs.push(width * uvScale, accLen * uvScale);

    if (i < points.length - 1) {
      const b = i * 2;
      indices.push(b, b + 2, b + 1);
      indices.push(b + 1, b + 2, b + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Computes perpendicular distance from point (px, pz) to a polyline.
 */
export function distToPolyline(px, pz, points) {
  let minD = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
    const cx = ax + t * abx;
    const cz = az + t * abz;
    const d = Math.hypot(px - cx, pz - cz);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Samples a point & tangent angle at normalized distance t along a polyline.
 */
export function samplePolyline(points, t) {
  const lens = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    lens.push(total);
  }
  const target = THREE.MathUtils.clamp(t, 0, 1) * total;
  for (let i = 1; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const segLen = lens[i] - lens[i - 1] || 1;
      const u = (target - lens[i - 1]) / segLen;
      const a = points[i - 1];
      const b = points[i];
      return {
        x: a[0] + (b[0] - a[0]) * u,
        z: a[1] + (b[1] - a[1]) * u,
        angle: Math.atan2(b[0] - a[0], b[1] - a[1]),
      };
    }
  }
  return { x: points[0][0], z: points[0][1], angle: 0 };
}
