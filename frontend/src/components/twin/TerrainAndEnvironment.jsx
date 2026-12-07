import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import {
  buildRoadRibbonGeometry,
  buildSlopedEmbankmentGeometry,
  createAsphaltPBR,
  createConcretePBR,
  createTerrainPBR,
  getFrameAtKm,
} from "./highwayMath";

export default function TerrainAndEnvironment({
  curve,
  corridorLength = 260,
  totalLengthKm,
  envMode,
  showLabels,
  lowQualityMode,
}) {
  const asphaltPBR = useMemo(() => createAsphaltPBR(), []);
  const concretePBR = useMemo(() => createConcretePBR(), []);
  const terrainPBR = useMemo(() => createTerrainPBR(), []);

  const segs = lowQualityMode ? 140 : 280;
  const uvScale = Math.round(corridorLength * 0.2);
  const roadGeo = useMemo(() => buildRoadRibbonGeometry(curve, segs, 6.4, 0.08, uvScale), [curve, segs, uvScale]);
  const shoulderGeo = useMemo(() => buildRoadRibbonGeometry(curve, segs, 8.0, 0.03, uvScale), [curve, segs, uvScale]);
  const embankmentGeo = useMemo(
    () => buildSlopedEmbankmentGeometry(curve, segs, 8.0, 14.2, 1.7),
    [curve, segs]
  );

  // Natural rolling terrain sized to the full corridor length
  const terrainGeo = useMemo(() => {
    const tSegs = lowQualityMode ? 60 : 110;
    const terrainW = corridorLength + 200;
    const geo = new THREE.PlaneGeometry(terrainW, 240, tSegs, tSegs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.abs(z);
      const ridge =
        dist > 34
          ? (Math.sin(x * 0.032) * Math.cos(z * 0.045) * 6.5 +
              Math.sin(x * 0.075 + z * 0.06) * 2.4 +
              Math.cos(x * 0.14 - z * 0.11) * 0.8) *
            Math.min(1, (dist - 34) / 45)
          : Math.sin(x * 0.045) * 0.35 + Math.cos(z * 0.08) * 0.15;
      pos.setY(i, ridge - 0.85);
    }
    geo.computeVertexNormals();
    return geo;
  }, [lowQualityMode, corridorLength]);

  // Multi-cluster organic trees scaled to corridor length
  const treeCount = lowQualityMode ? 65 : Math.min(220, Math.round(corridorLength * 0.45));
  const trunkRef = useRef();
  const canopyRef = useRef();

  const treeTransforms = useMemo(() => {
    const items = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < treeCount; i++) {
      const t = (i + 0.37) / treeCount;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const offset = side * (11.5 + ((i * 23) % 34));
      const p = pt.clone().addScaledVector(right, offset);
      const scale = 0.75 + ((i * 19) % 11) * 0.07;
      const yaw = ((i * 47) % 360) * (Math.PI / 180);
      items.push({ x: p.x, y: -0.75, z: p.z, scale, yaw });
    }
    return items;
  }, [curve, treeCount]);

  useLayoutEffect(() => {
    if (!trunkRef.current || !canopyRef.current) return;
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color("#3b4d2b"),
      new THREE.Color("#485c34"),
      new THREE.Color("#334427"),
      new THREE.Color("#52633a"),
    ];

    treeTransforms.forEach((tr, i) => {
      dummy.position.set(tr.x, tr.y + 1.35 * tr.scale, tr.z);
      dummy.rotation.set(0, tr.yaw, 0.03 * ((i % 3) - 1));
      dummy.scale.set(tr.scale, tr.scale, tr.scale);
      dummy.updateMatrix();
      trunkRef.current.setMatrixAt(i, dummy.matrix);

      // 3 overlapping organic foliage clusters per tree
      const offsets = [
        [0, 3.0, 0, 1.15, 0.85, 1.05],
        [0.45, 2.55, 0.35, 0.85, 0.7, 0.85],
        [-0.4, 2.65, -0.3, 0.9, 0.72, 0.85],
      ];
      offsets.forEach(([ox, oy, oz, sx, sy, sz], cIdx) => {
        const idx = i * 3 + cIdx;
        dummy.position.set(tr.x + ox * tr.scale, tr.y + oy * tr.scale, tr.z + oz * tr.scale);
        dummy.rotation.set(cIdx * 0.4, tr.yaw + cIdx * 1.1, 0);
        dummy.scale.set(sx * tr.scale, sy * tr.scale, sz * tr.scale);
        dummy.updateMatrix();
        canopyRef.current.setMatrixAt(idx, dummy.matrix);
        canopyRef.current.setColorAt(idx, palette[(i + cIdx) % palette.length]);
      });
    });
    trunkRef.current.instanceMatrix.needsUpdate = true;
    canopyRef.current.instanceMatrix.needsUpdate = true;
    if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
  }, [treeTransforms]);

  // Instanced Median Concrete Crash Barriers, Outer W-Beam Guardrails, Road Studs & Streetlights
  const barrierCount = lowQualityMode ? 90 : Math.min(350, Math.round(corridorLength * 0.7));
  const barrierRef = useRef();
  const studCount = lowQualityMode ? 80 : Math.min(260, Math.round(corridorLength * 0.5));
  const studRef = useRef();
  const lightCount = lowQualityMode ? 24 : Math.min(90, Math.round(corridorLength * 0.18));
  const poleRef = useRef();
  const armRef = useRef();
  const bulbRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (barrierRef.current) {
      for (let i = 0; i < barrierCount; i++) {
        const t = (i + 0.5) / barrierCount;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t).normalize();
        const yaw = Math.atan2(-tan.z, tan.x);
        dummy.position.set(pt.x, pt.y + 0.25, pt.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barrierRef.current.setMatrixAt(i, dummy.matrix);
      }
      barrierRef.current.instanceMatrix.needsUpdate = true;
    }

    if (poleRef.current && armRef.current && bulbRef.current) {
      for (let i = 0; i < lightCount; i++) {
        const t = (i + 0.5) / lightCount;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t).normalize();
        const yaw = Math.atan2(-tan.z, tan.x);

        dummy.position.set(pt.x, pt.y + 1.9, pt.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pt.x, pt.y + 3.7, pt.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        armRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pt.x, pt.y + 3.65, pt.z);
        dummy.updateMatrix();
        bulbRef.current.setMatrixAt(i, dummy.matrix);
      }
      poleRef.current.instanceMatrix.needsUpdate = true;
      armRef.current.instanceMatrix.needsUpdate = true;
      bulbRef.current.instanceMatrix.needsUpdate = true;
    }

    if (studRef.current) {
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < studCount; i++) {
        const pairIdx = Math.floor(i / 2);
        const side = i % 2 === 0 ? 2.75 : -2.75;
        const t = (pairIdx + 0.5) / (studCount / 2);
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, up).normalize();
        const pos = pt.clone().addScaledVector(right, side);
        dummy.position.set(pos.x, pos.y + 0.1, pos.z);
        dummy.rotation.set(0, Math.atan2(-tan.z, tan.x), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        studRef.current.setMatrixAt(i, dummy.matrix);
      }
      studRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [curve, barrierCount, lightCount, studCount]);

  // Kilometer Milestone Posts
  const kmPosts = useMemo(() => {
    const step = totalLengthKm > 60 ? 10 : 5;
    const out = [];
    for (let km = 0; km <= totalLengthKm; km += step) {
      const frame = getFrameAtKm(curve, km, totalLengthKm);
      const pos = frame.point.clone().addScaledVector(frame.right, 4.3);
      out.push({ km, pos, yaw: frame.yaw });
    }
    return out;
  }, [curve, totalLengthKm]);

  const isNight = envMode === "night";

  return (
    <group>
      {/* Natural Textured Terrain */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          map={terrainPBR.map}
          bumpMap={terrainPBR.bumpMap}
          bumpScale={0.25}
          color={isNight ? "#475569" : "#ffffff"}
          roughness={0.96}
        />
      </mesh>

      {/* Sloped Earthwork Embankments */}
      <mesh geometry={embankmentGeo} receiveShadow>
        <meshStandardMaterial color={isNight ? "#3f3f46" : "#71685a"} roughness={0.95} />
      </mesh>

      {/* Granular Paved Shoulders */}
      <mesh geometry={shoulderGeo} receiveShadow>
        <meshStandardMaterial
          map={concretePBR.map}
          bumpMap={concretePBR.bumpMap}
          bumpScale={0.04}
          color="#8c929a"
          roughness={0.88}
        />
      </mesh>

      {/* Multi-Lane Asphalt Carriageway */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={asphaltPBR.map}
          bumpMap={asphaltPBR.bumpMap}
          bumpScale={0.05}
          roughnessMap={asphaltPBR.roughnessMap}
          roughness={0.82}
          metalness={0.05}
        />
      </mesh>

      {/* Central Median New Jersey Concrete Barriers */}
      <instancedMesh ref={barrierRef} args={[null, null, barrierCount]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.42, 0.24]} />
        <meshStandardMaterial map={concretePBR.map} color="#cbd5e1" roughness={0.75} />
      </instancedMesh>

      {/* Reflective Road Studs (Cat's Eyes) */}
      <instancedMesh ref={studRef} args={[null, null, studCount]}>
        <boxGeometry args={[0.14, 0.04, 0.14]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f59e0b"
          emissiveIntensity={isNight ? 1.8 : 0.25}
          metalness={0.6}
          roughness={0.2}
        />
      </instancedMesh>

      {/* Realistic Multi-Cluster Roadside Trees */}
      <instancedMesh ref={trunkRef} args={[null, null, treeCount]} castShadow>
        <cylinderGeometry args={[0.1, 0.22, 2.7, 7]} />
        <meshStandardMaterial color="#4a3b2c" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={canopyRef} args={[null, null, treeCount * 3]} castShadow receiveShadow>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial roughness={0.9} metalness={0.02} />
      </instancedMesh>

      {/* Galvanized Steel Streetlights */}
      <instancedMesh ref={poleRef} args={[null, null, lightCount]} castShadow>
        <cylinderGeometry args={[0.045, 0.08, 3.6, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={armRef} args={[null, null, lightCount]}>
        <boxGeometry args={[0.12, 0.06, 1.5]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={bulbRef} args={[null, null, lightCount]}>
        <boxGeometry args={[0.18, 0.08, 1.65]} />
        <meshStandardMaterial
          color={isNight ? "#fef3c7" : "#e2e8f0"}
          emissive={isNight ? "#fde68a" : "#000000"}
          emissiveIntensity={isNight ? 2.2 : 0}
        />
      </instancedMesh>

      {/* NHAI-Style Kilometer Milestone Stones */}
      {kmPosts.map(({ km, pos, yaw }) => (
        <group key={km} position={[pos.x, pos.y, pos.z]} rotation={[0, yaw, 0]}>
          <mesh castShadow position={[0, 0.5, 0]}>
            <boxGeometry args={[0.32, 1.0, 0.16]} />
            <meshStandardMaterial map={concretePBR.map} color="#f8fafc" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.88, 0]}>
            <boxGeometry args={[0.33, 0.26, 0.17]} />
            <meshStandardMaterial color="#d97706" roughness={0.5} />
          </mesh>
          {showLabels && (
            <Html position={[0, 1.45, 0]} center distanceFactor={42}>
              <div className="px-1.5 py-0.5 rounded bg-white/95 border border-slate-300 text-[10px] font-semibold text-navy-800 shadow-sm whitespace-nowrap pointer-events-none">
                Km {km}
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  );
}
