import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Sky, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useTwinStore } from "../store/twinStore";
import { buildHighwayCurve, getFrameAtKm } from "./twin/highwayMath";
import TerrainAndEnvironment from "./twin/TerrainAndEnvironment";
import InfrastructureModels from "./twin/InfrastructureModels";
import TrafficSimulation from "./twin/TrafficSimulation";

function GltfAsset({ url, position }) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => scene.clone(), [scene]);
  return <primitive object={cloned} position={position} scale={1.2} />;
}

function CameraController({ curve, totalLengthKm, structures }) {
  const { camera } = useThree();
  const controlsRef = useRef();
  const { cameraMode, cameraTrigger, selectedStructure, setCameraMode } = useTwinStore();
  const targetPos = useRef(new THREE.Vector3(36, 22, 54));
  const targetLook = useRef(new THREE.Vector3(0, 0, 0));
  const animating = useRef(false);
  const flyProgress = useRef(0.05);

  useEffect(() => {
    if (cameraMode === "top") {
      targetPos.current.set(0, 105, 0.1);
      targetLook.current.set(0, 0, 0);
      animating.current = true;
    } else if (cameraMode === "side") {
      targetPos.current.set(0, 10, 80);
      targetLook.current.set(0, 1, 0);
      animating.current = true;
    } else if (cameraMode === "reset" || cameraMode === "perspective") {
      targetPos.current.set(36, 22, 54);
      targetLook.current.set(0, 0, 0);
      animating.current = true;
    } else if (cameraMode === "flyover") {
      flyProgress.current = 0.05;
      animating.current = false;
    } else if (cameraMode === "focus" && selectedStructure) {
      const idx = structures.findIndex((s) => s.identifier === selectedStructure.identifier);
      const km =
        selectedStructure.chainage_km != null
          ? selectedStructure.chainage_km
          : (Math.max(0, idx) / Math.max(1, structures.length)) * totalLengthKm;
      const { point } = getFrameAtKm(curve, km, totalLengthKm);
      targetLook.current.copy(point);
      targetPos.current.set(point.x + 12, point.y + 7.5, point.z + 15);
      animating.current = true;
    }
  }, [cameraMode, cameraTrigger, selectedStructure, curve, totalLengthKm, structures]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    if (cameraMode === "flyover") {
      flyProgress.current = (flyProgress.current + delta * 0.028) % 0.94;
      const t = flyProgress.current;
      const lookT = Math.min(0.99, t + 0.08);
      const pt = curve.getPointAt(t);
      const ahead = curve.getPointAt(lookT);
      const desiredCam = new THREE.Vector3(pt.x - 4, pt.y + 9.5, pt.z + 13);
      camera.position.lerp(desiredCam, Math.min(1, delta * 2.5));
      controlsRef.current.target.lerp(ahead, Math.min(1, delta * 3));
      controlsRef.current.update();
      return;
    }

    if (!animating.current) return;
    const step = Math.min(1, delta * 4.5);
    camera.position.lerp(targetPos.current, step);
    controlsRef.current.target.lerp(targetLook.current, step);
    controlsRef.current.update();
    if (camera.position.distanceTo(targetPos.current) < 0.25) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={5}
      maxDistance={320}
      maxPolarAngle={Math.PI / 2.04}
      onStart={() => {
        animating.current = false;
        if (cameraMode === "flyover") setCameraMode("perspective");
      }}
    />
  );
}

const ENV_CONFIG = {
  daylight: {
    bg: "#d8e7f5",
    sunPos: [45, 58, 32],
    sunColor: "#fffdf5",
    sunInt: 1.45,
    ambInt: 0.48,
    preset: "park",
    turbidity: 2.5,
    rayleigh: 0.7,
  },
  golden: {
    bg: "#ebd4bc",
    sunPos: [70, 14, 35],
    sunColor: "#fdba74",
    sunInt: 1.2,
    ambInt: 0.42,
    preset: "sunset",
    turbidity: 7.5,
    rayleigh: 2.2,
  },
  overcast: {
    bg: "#cbd5e1",
    sunPos: [20, 60, 20],
    sunColor: "#e2e8f0",
    sunInt: 0.75,
    ambInt: 0.72,
    preset: "city",
    turbidity: 10,
    rayleigh: 0.4,
  },
  night: {
    bg: "#0b1526",
    sunPos: [-20, 18, -30],
    sunColor: "#93c5fd",
    sunInt: 0.35,
    ambInt: 0.25,
    preset: "night",
    turbidity: 1,
    rayleigh: 0.2,
  },
};

export default function HighwayTwinCanvas({ twinData, structures }) {
  const { envMode, showLabels, lowQualityMode, customModelUrl, setSelectedStructure } = useTwinStore();
  const totalLenKm = Math.max(10, twinData?.total_length_km || 42.5);
  const structCount = twinData?.structures?.length || 15;
  const corridorLength = Math.max(240, Math.min(920, structCount * 14));

  const { curve, isGeoAligned } = useMemo(
    () => buildHighwayCurve(twinData?.structures || [], corridorLength),
    [twinData?.structures, corridorLength]
  );

  const cfg = ENV_CONFIG[envMode] || ENV_CONFIG.daylight;

  return (
    <div className="relative w-full h-full min-h-[500px] rounded border border-slate-200 overflow-hidden bg-slate-900">
      <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded bg-white/90 border border-slate-200 text-[11px] font-medium text-navy-800 shadow-sm">
        {isGeoAligned
          ? "Corridor Alignment: Derived from Verified DPR Coordinates"
          : "Illustrative Corridor Alignment (Chainage-Driven; Exact GPS Coordinates Unavailable)"}
      </div>

      <Canvas
        shadows={lowQualityMode ? false : "soft"}
        dpr={lowQualityMode ? 1 : [1, 1.75]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
        camera={{ position: [42, 26, 62], fov: 44, far: 1200 }}
        onPointerMissed={() => setSelectedStructure(null)}
      >
        <color attach="background" args={[cfg.bg]} />
        <fog attach="fog" args={[cfg.bg, 160, 480]} />

        {envMode !== "night" && (
          <Sky sunPosition={cfg.sunPos} turbidity={cfg.turbidity} rayleigh={cfg.rayleigh} />
        )}

        <ambientLight intensity={cfg.ambInt} />
        <directionalLight
          castShadow={!lowQualityMode}
          position={cfg.sunPos}
          color={cfg.sunColor}
          intensity={cfg.sunInt}
          shadow-mapSize-width={lowQualityMode ? 512 : 2048}
          shadow-mapSize-height={lowQualityMode ? 512 : 2048}
          shadow-bias={-0.0004}
          shadow-camera-left={-85}
          shadow-camera-right={85}
          shadow-camera-top={85}
          shadow-camera-bottom={-85}
        />

        <Suspense fallback={null}>
          <Environment preset={cfg.preset} />
        </Suspense>

        <TerrainAndEnvironment
          curve={curve}
          corridorLength={corridorLength}
          totalLengthKm={totalLenKm}
          envMode={envMode}
          showLabels={showLabels}
          lowQualityMode={lowQualityMode}
        />

        <InfrastructureModels
          curve={curve}
          totalLengthKm={totalLenKm}
          structures={structures}
        />

        <TrafficSimulation curve={curve} />

        {customModelUrl && (
          <Suspense fallback={null}>
            <GltfAsset url={customModelUrl} position={[0, 1.5, -10]} />
          </Suspense>
        )}

        <CameraController curve={curve} totalLengthKm={totalLenKm} structures={structures} />
      </Canvas>
    </div>
  );
}
