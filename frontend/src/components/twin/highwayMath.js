import * as THREE from "three";

export const CORRIDOR_LENGTH_UNITS = 260;

export function buildHighwayCurve(structures = [], corridorLength = CORRIDOR_LENGTH_UNITS) {
  const geo = structures
    .filter((s) => s.lat != null && s.lon != null)
    .sort((a, b) => (a.chainage_km || 0) - (b.chainage_km || 0));

  if (geo.length >= 3) {
    const lats = geo.map((s) => s.lat);
    const lons = geo.map((s) => s.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const spanLat = Math.max(0.01, maxLat - minLat);
    const spanLon = Math.max(0.01, maxLon - minLon);

    const pts = geo.map((s, idx) => {
      const x = ((s.lon - minLon) / spanLon - 0.5) * corridorLength;
      const z = -((s.lat - minLat) / spanLat - 0.5) * (corridorLength * 0.45);
      const y = Math.sin((idx / Math.max(1, geo.length - 1)) * Math.PI * 1.5) * 0.7 + 0.55;
      return new THREE.Vector3(x, y, z);
    });
    return { curve: new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), isGeoAligned: true };
  }

  // Illustrative curved + undulating highway corridor when exact GPS alignment is unavailable
  const pts = [];
  const count = 15;
  const ampZ = Math.min(34, corridorLength * 0.08);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = (t - 0.5) * corridorLength;
    const z = Math.sin(t * Math.PI * 2.4) * ampZ + Math.cos(t * Math.PI * 1.1) * 5;
    const y = Math.sin(t * Math.PI * 2.5) * 0.9 + 0.75;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return { curve: new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), isGeoAligned: false };
}

export function getFrameAtKm(curve, km, totalLenKm) {
  const t = Math.min(0.995, Math.max(0.005, (km || 0) / Math.max(1, totalLenKm)));
  const point = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
  const yaw = Math.atan2(-tangent.z, tangent.x);
  return { t, point, tangent, right, yaw };
}

export function buildRoadRibbonGeometry(curve, segments = 200, width = 6.2, yOffset = 0, uvScale = 28) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();

    const leftPt = pt.clone().addScaledVector(right, -width / 2);
    const rightPt = pt.clone().addScaledVector(right, width / 2);
    positions.push(leftPt.x, leftPt.y + yOffset, leftPt.z);
    positions.push(rightPt.x, rightPt.y + yOffset, rightPt.z);

    uvs.push(0, t * uvScale);
    uvs.push(1, t * uvScale);

    if (i < segments) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildSlopedEmbankmentGeometry(curve, segments = 180, topWidth = 7.4, bottomWidth = 12.8, drop = 1.6) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();

    const p0 = pt.clone().addScaledVector(right, -bottomWidth / 2);
    const p1 = pt.clone().addScaledVector(right, -topWidth / 2);
    const p2 = pt.clone().addScaledVector(right, topWidth / 2);
    const p3 = pt.clone().addScaledVector(right, bottomWidth / 2);

    positions.push(p0.x, p0.y - drop, p0.z);
    positions.push(p1.x, p1.y - 0.04, p1.z);
    positions.push(p2.x, p2.y - 0.04, p2.z);
    positions.push(p3.x, p3.y - drop, p3.z);

    uvs.push(0, t * 20, 0.25, t * 20, 0.75, t * 20, 1, t * 20);

    if (i < segments) {
      const row0 = i * 4;
      const row1 = (i + 1) * 4;
      for (let k = 0; k < 3; k++) {
        indices.push(row0 + k, row0 + k + 1, row1 + k);
        indices.push(row0 + k + 1, row1 + k + 1, row1 + k);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createAsphaltPBR() {
  const size = 1024;
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");

  // Realistic weathered bitumen base
  cCtx.fillStyle = "#2b3038";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#d8d8d8";
  rCtx.fillRect(0, 0, size, size);

  // Subtle tire-wear tracks (slightly darker & smoother)
  [175, 340, 684, 849].forEach((tx) => {
    const grad = cCtx.createLinearGradient(tx - 45, 0, tx + 45, 0);
    grad.addColorStop(0, "rgba(22,26,32,0)");
    grad.addColorStop(0.5, "rgba(22,26,32,0.32)");
    grad.addColorStop(1, "rgba(22,26,32,0)");
    cCtx.fillStyle = grad;
    cCtx.fillRect(tx - 45, 0, 90, size);

    const rGrad = rCtx.createLinearGradient(tx - 45, 0, tx + 45, 0);
    rGrad.addColorStop(0, "rgba(150,150,150,0)");
    rGrad.addColorStop(0.5, "rgba(150,150,150,0.45)");
    rGrad.addColorStop(1, "rgba(150,150,150,0)");
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(tx - 45, 0, 90, size);
  });

  // Mineral aggregate speckle
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 30 + Math.floor(Math.random() * 44);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    cCtx.fillRect(x, y, 2, 2);

    const bv = 95 + Math.floor(Math.random() * 70);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Thermoplastic edge lines (continuous)
  cCtx.fillStyle = "#e8edf2";
  cCtx.fillRect(28, 0, 12, size);
  cCtx.fillRect(size - 40, 0, 12, size);

  // Dashed lane dividers (4-lane divided carriageway)
  for (let y = 24; y < size; y += 128) {
    cCtx.fillRect(256, y, 10, 64);
    cCtx.fillRect(size - 266, y, 10, 64);
  }

  // Central median curb & soil bed
  cCtx.fillStyle = "#64748b";
  cCtx.fillRect(486, 0, 52, size);
  cCtx.fillStyle = "#475569";
  cCtx.fillRect(494, 0, 36, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  [map, bumpMap, roughnessMap].forEach((t) => {
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap, roughnessMap };
}

export function createConcretePBR() {
  const size = 512;
  const cCan = document.createElement("canvas");
  const bCan = document.createElement("canvas");
  cCan.width = bCan.width = size;
  cCan.height = bCan.height = size;
  const cCtx = cCan.getContext("2d");
  const bCtx = bCan.getContext("2d");

  cCtx.fillStyle = "#b8bec6";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Formwork panel seams
  cCtx.strokeStyle = "rgba(90,98,108,0.22)";
  cCtx.lineWidth = 2;
  for (let i = 64; i < size; i += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, i);
    cCtx.lineTo(size, i);
    cCtx.stroke();
  }

  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 162 + Math.floor(Math.random() * 44);
    cCtx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    cCtx.fillRect(x, y, 2, 2);

    const bv = 105 + Math.floor(Math.random() * 50);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(cCan);
  const bumpMap = new THREE.CanvasTexture(bCan);
  [map, bumpMap].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

export function createTerrainPBR() {
  const size = 512;
  const cCan = document.createElement("canvas");
  const bCan = document.createElement("canvas");
  cCan.width = bCan.width = size;
  cCan.height = bCan.height = size;
  const cCtx = cCan.getContext("2d");
  const bCtx = bCan.getContext("2d");

  // Natural muted Indian dry-grass & soil base
  cCtx.fillStyle = "#5c6b47";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 68 + Math.floor(Math.random() * 42);
    const g = 82 + Math.floor(Math.random() * 40);
    const b = 50 + Math.floor(Math.random() * 28);
    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(x, y, 3, 3);

    const bv = 85 + Math.floor(Math.random() * 85);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 3, 3);
  }

  const map = new THREE.CanvasTexture(cCan);
  const bumpMap = new THREE.CanvasTexture(bCan);
  [map, bumpMap].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(16, 16);
    t.anisotropy = 4;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}
