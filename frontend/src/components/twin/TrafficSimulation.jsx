import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useTwinStore } from "../../store/twinStore";

const VEHICLE_SPECS = [
  { kind: "car", bodyColor: "#cbd5e1" },
  { kind: "car", bodyColor: "#334155" },
  { kind: "truck", bodyColor: "#b45309" },
  { kind: "bus", bodyColor: "#166534" },
];

function RealisticVehicle({ kind, bodyColor, isNight }) {
  if (kind === "truck") {
    return (
      <group>
        {/* Cab */}
        <mesh castShadow position={[1.05, 0.45, 0]}>
          <boxGeometry args={[0.85, 0.72, 0.88]} />
          <meshStandardMaterial color={bodyColor} metalness={0.45} roughness={0.35} />
        </mesh>
        {/* Windshield */}
        <mesh position={[1.48, 0.54, 0]}>
          <boxGeometry args={[0.04, 0.34, 0.78]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.1} />
        </mesh>
        {/* Cargo Container */}
        <mesh castShadow position={[-0.5, 0.56, 0]}>
          <boxGeometry args={[2.1, 0.95, 0.92]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </mesh>
        {/* Wheels */}
        {[-1.1, -0.35, 1.0].map((wx) =>
          [-0.44, 0.44].map((wz) => (
            <mesh key={`${wx}-${wz}`} position={[wx, 0.14, wz]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.1, 12]} />
              <meshStandardMaterial color="#111827" roughness={0.85} />
            </mesh>
          ))
        )}
        {/* Headlights */}
        {[-0.3, 0.3].map((hz) => (
          <mesh key={hz} position={[1.49, 0.25, hz]}>
            <boxGeometry args={[0.03, 0.1, 0.14]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fef08a" emissiveIntensity={isNight ? 3.2 : 0.3} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === "bus") {
    return (
      <group>
        <mesh castShadow position={[0, 0.55, 0]}>
          <boxGeometry args={[3.1, 0.92, 0.92]} />
          <meshStandardMaterial color={bodyColor} metalness={0.35} roughness={0.4} />
        </mesh>
        {/* Tinted Window Band */}
        <mesh position={[0.05, 0.68, 0]}>
          <boxGeometry args={[2.95, 0.34, 0.94]} />
          <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.12} />
        </mesh>
        {[-0.95, 0.95].map((wx) =>
          [-0.44, 0.44].map((wz) => (
            <mesh key={`${wx}-${wz}`} position={[wx, 0.14, wz]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.1, 12]} />
              <meshStandardMaterial color="#111827" roughness={0.85} />
            </mesh>
          ))
        )}
        {[-0.3, 0.3].map((hz) => (
          <mesh key={hz} position={[1.56, 0.28, hz]}>
            <boxGeometry args={[0.03, 0.1, 0.14]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fef08a" emissiveIntensity={isNight ? 3.2 : 0.3} />
          </mesh>
        ))}
      </group>
    );
  }

  // Realistic Sedan / SUV
  return (
    <group>
      {/* Lower Chassis */}
      <mesh castShadow position={[0, 0.24, 0]}>
        <boxGeometry args={[1.65, 0.28, 0.78]} />
        <meshStandardMaterial color={bodyColor} metalness={0.65} roughness={0.26} />
      </mesh>
      {/* Cabin */}
      <mesh castShadow position={[-0.08, 0.48, 0]}>
        <boxGeometry args={[0.92, 0.25, 0.68]} />
        <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.12} />
      </mesh>
      {/* 4 Wheels */}
      {[-0.5, 0.5].map((wx) =>
        [-0.38, 0.38].map((wz) => (
          <mesh key={`${wx}-${wz}`} position={[wx, 0.12, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.08, 12]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        ))
      )}
      {/* Headlights */}
      {[-0.24, 0.24].map((hz) => (
        <mesh key={hz} position={[0.84, 0.24, hz]}>
          <boxGeometry args={[0.03, 0.08, 0.12]} />
          <meshStandardMaterial color="#fef3c7" emissive="#fef08a" emissiveIntensity={isNight ? 3.0 : 0.3} />
        </mesh>
      ))}
    </group>
  );
}

export default function TrafficSimulation({ curve }) {
  const { trafficEnabled, trafficPaused, trafficSpeed, trafficDensity, envMode } = useTwinStore();
  const groupRefs = useRef([]);

  const vehicles = useMemo(() => {
    const arr = [];
    for (let i = 0; i < trafficDensity; i++) {
      const spec = VEHICLE_SPECS[i % VEHICLE_SPECS.length];
      const dir = i % 2 === 0 ? 1 : -1;
      arr.push({
        ...spec,
        dir,
        laneOffset: dir * (1.15 + (i % 2) * 1.05),
        t0: (i / trafficDensity) % 1,
        speedFactor: 0.016 + (i % 3) * 0.004,
      });
    }
    return arr;
  }, [trafficDensity]);

  const progressRef = useRef(0);

  useFrame((_, delta) => {
    if (!trafficEnabled || trafficPaused) return;
    progressRef.current += delta * trafficSpeed;

    const up = new THREE.Vector3(0, 1, 0);
    vehicles.forEach((v, idx) => {
      const ref = groupRefs.current[idx];
      if (!ref) return;

      let t = (v.t0 + v.dir * progressRef.current * v.speedFactor) % 1;
      if (t < 0) t += 1;

      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const pos = pt.clone().addScaledVector(right, v.laneOffset);

      ref.position.set(pos.x, pos.y + 0.08, pos.z);
      const yaw = Math.atan2(-tan.z, tan.x) + (v.dir < 0 ? Math.PI : 0);
      ref.rotation.set(0, yaw, 0);
    });
  });

  if (!trafficEnabled) return null;
  const isNight = envMode === "night";

  return (
    <group>
      {vehicles.map((v, idx) => (
        <group key={idx} ref={(el) => (groupRefs.current[idx] = el)}>
          <RealisticVehicle kind={v.kind} bodyColor={v.bodyColor} isNight={isNight} />
        </group>
      ))}
    </group>
  );
}
