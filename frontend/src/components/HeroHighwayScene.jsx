import React, { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Environment, Html } from "@react-three/drei";
import * as THREE from "three";
import { buildHighwayCurve, buildRoadRibbonGeometry, createAsphaltPBR, getFrameAtKm } from "./twin/highwayMath";

const DEMO_STRUCTURES = [
  { id: "DEMO-BR-01", type: "Bridge", km: 8.5, span: "4x30m", status: "Validated", color: "#10b981" },
  { id: "DEMO-VUP-01", type: "Underpass", km: 16.5, span: "1x20m", status: "Validated", color: "#06b6d4" },
  { id: "DEMO-BR-03", type: "Major Bridge", km: 24.0, span: "3x25m vs 2x25m", status: "Discrepancy Flagged", color: "#ef4444" },
  { id: "DEMO-ROB-01", type: "Flyover / ROB", km: 33.0, span: "1x45m", status: "Validated", color: "#06b6d4" },
];

function MovingVehicles({ curve }) {
  const refs = useRef([]);
  const tRef = useRef(0);
  const cars = useMemo(
    () => [
      { t0: 0.05, dir: 1, lane: 1.3, color: "#38bdf8" },
      { t0: 0.32, dir: 1, lane: 1.8, color: "#f8fafc" },
      { t0: 0.58, dir: -1, lane: -1.3, color: "#10b981" },
      { t0: 0.82, dir: -1, lane: -1.8, color: "#f59e0b" },
    ],
    []
  );

  useFrame((_, delta) => {
    tRef.current += delta * 0.035;
    const up = new THREE.Vector3(0, 1, 0);
    cars.forEach((c, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      let t = (c.t0 + c.dir * tRef.current) % 1;
      if (t < 0) t += 1;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const pos = pt.clone().addScaledVector(right, c.lane);
      mesh.position.set(pos.x, pos.y + 0.38, pos.z);
      mesh.rotation.set(0, Math.atan2(-tan.z, tan.x), 0);
    });
  });

  return (
    <group>
      {cars.map((c, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <boxGeometry args={[1.8, 0.55, 0.85]} />
          <meshStandardMaterial color={c.color} emissive={c.color} emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function HeroSceneContent({ interactive, onSelectDemo }) {
  const { curve } = useMemo(() => buildHighwayCurve([], 42.5), []);
  const roadGeo = useMemo(() => buildRoadRibbonGeometry(curve, 140, 5.8, 0.08), [curve]);
  const asphaltPBR = useMemo(() => createAsphaltPBR(), []);
  const camGroup = useRef();

  useFrame(({ clock }) => {
    if (!interactive && camGroup.current) {
      camGroup.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.12) * 0.14;
    }
  });

  return (
    <group ref={camGroup}>
      {/* Dark Charcoal Terrain Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} receiveShadow>
        <planeGeometry args={[240, 160]} />
        <meshStandardMaterial color="#091324" roughness={0.95} />
      </mesh>

      {/* Highway Ribbon */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={asphaltPBR.map}
          bumpMap={asphaltPBR.bumpMap}
          bumpScale={0.04}
          roughnessMap={asphaltPBR.roughnessMap}
          roughness={0.8}
        />
      </mesh>

      {/* Glowing Data Nodes & Bridges */}
      {DEMO_STRUCTURES.map((s) => {
        const { point, yaw } = getFrameAtKm(curve, s.km, 42.5);
        return (
          <group
            key={s.id}
            position={[point.x, point.y, point.z]}
            rotation={[0, yaw, 0]}
            onClick={(e) => {
              if (!interactive || !onSelectDemo) return;
              e.stopPropagation();
              onSelectDemo(s);
            }}
          >
            <mesh position={[0, 1.3, 0]}>
              <boxGeometry args={[5.5, 0.4, 6.2]} />
              <meshStandardMaterial color={s.color} emissive={s.color} emissiveIntensity={0.28} />
            </mesh>
            {[-2.2, 2.2].map((px) =>
              [-2.0, 2.0].map((pz) => (
                <mesh key={`${px}-${pz}`} position={[px, 0.55, pz]}>
                  <cylinderGeometry args={[0.25, 0.3, 1.3, 10]} />
                  <meshStandardMaterial color="#475569" />
                </mesh>
              ))
            )}
            {/* Glowing Inspection Beacon */}
            <mesh position={[0, 2.8, 0]}>
              <octahedronGeometry args={[0.42, 0]} />
              <meshStandardMaterial color={s.color} emissive={s.color} emissiveIntensity={1.8} />
            </mesh>
            {interactive && (
              <Html position={[0, 3.8, 0]} center distanceFactor={36}>
                <div className="px-2 py-0.5 rounded bg-slate-900/90 border border-cyan-400/40 text-[10px] font-semibold text-white whitespace-nowrap pointer-events-none">
                  {s.id} • {s.type}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <MovingVehicles curve={curve} />
    </group>
  );
}

export default function HeroHighwayScene({ interactive = false, onSelectDemo = null }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [28, 18, 44], fov: 44 }}>
      <color attach="background" args={["#060d1a"]} />
      <fog attach="fog" args={["#060d1a", 65, 165]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[30, 45, 20]} intensity={1.1} color="#e0f2fe" />
      <pointLight position={[-15, 12, 10]} intensity={1.2} color="#06b6d4" />
      <Suspense fallback={null}>
        <Environment preset="night" />
      </Suspense>
      <HeroSceneContent interactive={interactive} onSelectDemo={onSelectDemo} />
      <OrbitControls
        enablePan={interactive}
        enableZoom={interactive}
        enableRotate={true}
        autoRotate={!interactive}
        autoRotateSpeed={0.45}
        maxPolarAngle={Math.PI / 2.1}
      />
    </Canvas>
  );
}
