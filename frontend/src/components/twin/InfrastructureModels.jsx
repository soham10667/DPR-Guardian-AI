import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { createConcretePBR, getFrameAtKm } from "./highwayMath";
import { useTwinStore } from "../../store/twinStore";

const STATUS_COLOR = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#eab308",
  Low: "#0284c7",
  None: "#15803d",
};

function BridgeAssembly({ statusColor, showHighlights, isSelected, isHovered, exploded, concretePBR }) {
  const deckRef = useRef();
  const girderRef = useRef();
  const parapetRef = useRef();
  const bearingRef = useRef();
  const pierRef = useRef();
  const abutmentRef = useRef();

  useFrame((_, delta) => {
    const speed = Math.min(1, delta * 5.5);
    if (parapetRef.current) parapetRef.current.position.y += ((exploded ? 4.8 : 0) - parapetRef.current.position.y) * speed;
    if (deckRef.current) deckRef.current.position.y += ((exploded ? 3.5 : 0) - deckRef.current.position.y) * speed;
    if (girderRef.current) girderRef.current.position.y += ((exploded ? 2.3 : 0) - girderRef.current.position.y) * speed;
    if (bearingRef.current) bearingRef.current.position.y += ((exploded ? 1.3 : 0) - bearingRef.current.position.y) * speed;
    if (pierRef.current) pierRef.current.position.y += ((exploded ? 0.2 : 0) - pierRef.current.position.y) * speed;
    if (abutmentRef.current) abutmentRef.current.position.y += ((exploded ? -0.6 : 0) - abutmentRef.current.position.y) * speed;
  });

  const deckTint = showHighlights ? statusColor : "#cbd5e1";
  const emissive = isSelected || isHovered ? statusColor : "#000000";
  const emissiveInt = isSelected ? 0.28 : isHovered ? 0.16 : 0;

  return (
    <group>
      {/* Cantilevered Bridge Deck + Asphalt Wearing Coat */}
      <group ref={deckRef}>
        <mesh castShadow receiveShadow position={[0, 1.55, 0]}>
          <boxGeometry args={[8.4, 0.26, 6.6]} />
          <meshStandardMaterial
            map={concretePBR.map}
            bumpMap={concretePBR.bumpMap}
            bumpScale={0.04}
            color={deckTint}
            emissive={emissive}
            emissiveIntensity={emissiveInt}
            roughness={0.62}
          />
        </mesh>
        {/* Wearing Coat */}
        <mesh receiveShadow position={[0, 1.7, 0]}>
          <boxGeometry args={[8.4, 0.06, 5.8]} />
          <meshStandardMaterial color="#272c35" roughness={0.85} />
        </mesh>
        {/* Expansion Joints */}
        {[-4.1, 0, 4.1].map((jx) => (
          <mesh key={jx} position={[jx, 1.73, 0]}>
            <boxGeometry args={[0.1, 0.04, 6.4]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
          </mesh>
        ))}
        {exploded && (
          <Html position={[0, 2.2, 3.6]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-navy-800 text-white text-[9px] font-semibold whitespace-nowrap">
              Deck Slab & Expansion Joints
            </span>
          </Html>
        )}
      </group>

      {/* PSC Box Girders */}
      <group ref={girderRef}>
        {[-1.75, 1.75].map((gz) => (
          <mesh key={gz} castShadow receiveShadow position={[0, 1.18, gz]}>
            <boxGeometry args={[8.1, 0.52, 1.55]} />
            <meshStandardMaterial
              map={concretePBR.map}
              bumpMap={concretePBR.bumpMap}
              bumpScale={0.04}
              color="#aeb6c2"
              roughness={0.7}
            />
          </mesh>
        ))}
        {exploded && (
          <Html position={[-2.5, 1.3, 2.6]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-slate-700 text-white text-[9px] font-semibold whitespace-nowrap">
              PSC Box Girders
            </span>
          </Html>
        )}
      </group>

      {/* New Jersey Parapets + Galvanized Steel Railings */}
      <group ref={parapetRef}>
        {[-3.18, 3.18].map((pz) => (
          <group key={pz}>
            <mesh castShadow position={[0, 1.9, pz]}>
              <boxGeometry args={[8.4, 0.42, 0.24]} />
              <meshStandardMaterial map={concretePBR.map} color={showHighlights ? statusColor : "#d1d5db"} roughness={0.65} />
            </mesh>
            <mesh castShadow position={[0, 2.24, pz]}>
              <boxGeometry args={[8.4, 0.06, 0.08]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        ))}
        {exploded && (
          <Html position={[0, 2.55, -3.5]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-slate-700 text-white text-[9px] font-semibold whitespace-nowrap">
              Crash Parapets & Railings
            </span>
          </Html>
        )}
      </group>

      {/* Elastomeric Bearings & Pedestals */}
      <group ref={bearingRef}>
        {[-2.1, 2.1].map((bx) =>
          [-1.75, 1.75].map((bz) => (
            <mesh key={`${bx}-${bz}`} position={[bx, 0.88, bz]}>
              <boxGeometry args={[0.45, 0.14, 0.45]} />
              <meshStandardMaterial color="#111827" roughness={0.3} metalness={0.4} />
            </mesh>
          ))
        )}
        {exploded && (
          <Html position={[2.1, 1.1, 2.4]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-amber-700 text-white text-[9px] font-semibold whitespace-nowrap">
              Elastomeric Bearings
            </span>
          </Html>
        )}
      </group>

      {/* Hammerhead Pier Caps, Twin Cylindrical Piers & Pile Caps */}
      <group ref={pierRef}>
        {[-2.1, 2.1].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <mesh castShadow receiveShadow position={[0, 0.68, 0]}>
              <boxGeometry args={[0.95, 0.34, 5.6]} />
              <meshStandardMaterial map={concretePBR.map} color="#9ca3af" roughness={0.72} />
            </mesh>
            {[-1.75, 1.75].map((pz) => (
              <group key={pz} position={[0, 0, pz]}>
                <mesh castShadow receiveShadow position={[0, 0.0, 0]}>
                  <cylinderGeometry args={[0.32, 0.36, 1.35, 16]} />
                  <meshStandardMaterial map={concretePBR.map} color="#8b949e" roughness={0.75} />
                </mesh>
                <mesh receiveShadow position={[0, -0.65, 0]}>
                  <boxGeometry args={[1.15, 0.25, 1.15]} />
                  <meshStandardMaterial map={concretePBR.map} color="#6b7280" roughness={0.85} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {exploded && (
          <Html position={[-2.1, 0.5, 3.0]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-slate-600 text-white text-[9px] font-semibold whitespace-nowrap">
              Pier Caps & Concrete Piers
            </span>
          </Html>
        )}
      </group>

      {/* End Abutments & Wingwalls */}
      <group ref={abutmentRef}>
        {[-4.35, 4.35].map((ax) => (
          <mesh key={ax} castShadow receiveShadow position={[ax, 0.65, 0]}>
            <boxGeometry args={[0.65, 1.85, 6.8]} />
            <meshStandardMaterial map={concretePBR.map} color="#7b8490" roughness={0.8} />
          </mesh>
        ))}
        {exploded && (
          <Html position={[4.5, 0.7, -3.2]} center distanceFactor={28}>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[9px] font-semibold whitespace-nowrap">
              Abutments & Wingwalls
            </span>
          </Html>
        )}
      </group>
    </group>
  );
}

function FlyoverAssembly({ statusColor, showHighlights, isSelected, isHovered, concretePBR }) {
  const tint = showHighlights ? statusColor : "#cbd5e1";
  const emissive = isSelected || isHovered ? statusColor : "#000000";
  const emissiveInt = isSelected ? 0.28 : isHovered ? 0.16 : 0;

  return (
    <group>
      {/* Elevated Viaduct Deck */}
      <mesh castShadow receiveShadow position={[0, 2.75, 0]}>
        <boxGeometry args={[3.8, 0.44, 14.5]} />
        <meshStandardMaterial
          map={concretePBR.map}
          bumpMap={concretePBR.bumpMap}
          bumpScale={0.04}
          color={tint}
          emissive={emissive}
          emissiveIntensity={emissiveInt}
          roughness={0.62}
        />
      </mesh>
      <mesh receiveShadow position={[0, 2.99, 0]}>
        <boxGeometry args={[3.4, 0.05, 14.5]} />
        <meshStandardMaterial color="#272c35" roughness={0.85} />
      </mesh>
      {/* RE Wall Approach Ramps */}
      {[-9.8, 9.8].map((rz) => (
        <mesh key={rz} castShadow receiveShadow position={[0, 1.35, rz]} rotation={[rz > 0 ? 0.25 : -0.25, 0, 0]}>
          <boxGeometry args={[3.6, 0.4, 7.2]} />
          <meshStandardMaterial map={concretePBR.map} color="#8b949e" roughness={0.78} />
        </mesh>
      ))}
      {/* Portal Pier Columns + Caps */}
      {[-4.5, 4.5].map((pz) => (
        <group key={pz} position={[0, 0, pz]}>
          <mesh castShadow position={[0, 2.35, 0]}>
            <boxGeometry args={[3.5, 0.36, 0.85]} />
            <meshStandardMaterial map={concretePBR.map} color="#9ca3af" roughness={0.72} />
          </mesh>
          <mesh castShadow position={[0, 1.15, 0]}>
            <cylinderGeometry args={[0.42, 0.48, 2.4, 16]} />
            <meshStandardMaterial map={concretePBR.map} color="#8b949e" roughness={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function UnderpassAssembly({ statusColor, showHighlights, isSelected, isHovered, concretePBR }) {
  const tint = showHighlights ? statusColor : "#cbd5e1";
  const emissive = isSelected || isHovered ? statusColor : "#000000";
  const emissiveInt = isSelected ? 0.28 : isHovered ? 0.16 : 0;

  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 1.1, 0]}>
        <boxGeometry args={[3.6, 0.34, 7.2]} />
        <meshStandardMaterial
          map={concretePBR.map}
          bumpMap={concretePBR.bumpMap}
          bumpScale={0.04}
          color={tint}
          emissive={emissive}
          emissiveIntensity={emissiveInt}
          roughness={0.65}
        />
      </mesh>
      {[-1.6, 1.6].map((wx) => (
        <mesh key={wx} castShadow receiveShadow position={[wx, 0.42, 0]}>
          <boxGeometry args={[0.38, 1.45, 7.2]} />
          <meshStandardMaterial map={concretePBR.map} color="#8b949e" roughness={0.75} />
        </mesh>
      ))}
      <mesh receiveShadow position={[0, -0.2, 0]}>
        <boxGeometry args={[2.8, 0.1, 11.5]} />
        <meshStandardMaterial color="#2b3038" roughness={0.85} />
      </mesh>
    </group>
  );
}

function CulvertAssembly({ structure, statusColor, showHighlights, isSelected, isHovered, concretePBR }) {
  const tint = showHighlights ? statusColor : "#cbd5e1";
  const emissive = isSelected || isHovered ? statusColor : "#000000";
  const emissiveInt = isSelected ? 0.28 : isHovered ? 0.16 : 0;
  const isPipe = `${structure.label || ""} ${structure.identifier || ""}`.toLowerCase().includes("pipe");

  return (
    <group>
      {isPipe ? (
        /* Twin Hume Pipe Culvert */
        [-0.55, 0.55].map((px) => (
          <mesh key={px} castShadow receiveShadow position={[px, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.42, 0.42, 7.6, 16]} />
            <meshStandardMaterial
              map={concretePBR.map}
              bumpMap={concretePBR.bumpMap}
              bumpScale={0.04}
              color={tint}
              emissive={emissive}
              emissiveIntensity={emissiveInt}
              roughness={0.72}
            />
          </mesh>
        ))
      ) : (
        /* Multi-Cell Box Culvert */
        <mesh castShadow receiveShadow position={[0, 0.12, 0]}>
          <boxGeometry args={[1.8, 0.9, 7.4]} />
          <meshStandardMaterial
            map={concretePBR.map}
            bumpMap={concretePBR.bumpMap}
            bumpScale={0.04}
            color={tint}
            emissive={emissive}
            emissiveIntensity={emissiveInt}
            roughness={0.7}
          />
        </mesh>
      )}
      {[-3.75, 3.75].map((hz) => (
        <mesh key={hz} castShadow position={[0, 0.32, hz]}>
          <boxGeometry args={[2.7, 1.2, 0.28]} />
          <meshStandardMaterial map={concretePBR.map} color="#7b8490" roughness={0.8} />
        </mesh>
      ))}
      <mesh receiveShadow position={[0, -0.28, 0]}>
        <boxGeometry args={[1.5, 0.08, 11.5]} />
        <meshStandardMaterial color="#1e4d6b" roughness={0.18} metalness={0.25} />
      </mesh>
    </group>
  );
}

export default function InfrastructureModels({ curve, totalLengthKm, structures }) {
  const concretePBR = useMemo(() => createConcretePBR(), []);
  const {
    selectedStructure,
    hoveredId,
    showLabels,
    showIssueHighlights,
    explodedView,
    setSelectedStructure,
    setHoveredId,
  } = useTwinStore();

  // Spread structures evenly along the corridor if multiple lack chainage or share identical chainages
  const sortedForSpacing = useMemo(() => {
    const arr = [...structures].sort((a, b) => (a.chainage_km ?? 9999) - (b.chainage_km ?? 9999));
    let lastKm = -10;
    const minGapKm = Math.max(0.5, totalLengthKm / Math.max(1, arr.length * 1.15));
    return arr.map((s, idx) => {
      let km = s.chainage_km != null ? s.chainage_km : (idx / Math.max(1, arr.length)) * totalLengthKm;
      if (km - lastKm < minGapKm * 0.55) {
        km = lastKm + minGapKm * 0.55;
      }
      lastKm = km;
      return { ...s, _visualKm: Math.min(totalLengthKm, km) };
    });
  }, [structures, totalLengthKm]);

  const denseCorridor = structures.length > 22;

  return (
    <group>
      {sortedForSpacing.map((s) => {
        const { point, yaw } = getFrameAtKm(curve, s._visualKm, totalLengthKm);
        const isSelected = selectedStructure?.identifier === s.identifier;
        const isHovered = hoveredId === s.identifier;
        const statusColor = STATUS_COLOR[s.max_severity] || STATUS_COLOR.None;
        const showThisLabel = isSelected || isHovered || s.max_severity === "Critical" || (showLabels && !denseCorridor);

        return (
          <group
            key={s.id}
            position={[point.x, point.y, point.z]}
            rotation={[0, yaw, 0]}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedStructure(s);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredId(s.identifier);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              setHoveredId(null);
              document.body.style.cursor = "auto";
            }}
          >
            {s.node_type === "bridge" && (
              <BridgeAssembly
                statusColor={statusColor}
                showHighlights={showIssueHighlights}
                isSelected={isSelected}
                isHovered={isHovered}
                exploded={explodedView && isSelected}
                concretePBR={concretePBR}
              />
            )}
            {s.node_type === "overpass" && (
              <FlyoverAssembly
                statusColor={statusColor}
                showHighlights={showIssueHighlights}
                isSelected={isSelected}
                isHovered={isHovered}
                concretePBR={concretePBR}
              />
            )}
            {s.node_type === "underpass" && (
              <UnderpassAssembly
                statusColor={statusColor}
                showHighlights={showIssueHighlights}
                isSelected={isSelected}
                isHovered={isHovered}
                concretePBR={concretePBR}
              />
            )}
            {s.node_type === "culvert" && (
              <CulvertAssembly
                structure={s}
                statusColor={statusColor}
                showHighlights={showIssueHighlights}
                isSelected={isSelected}
                isHovered={isHovered}
                concretePBR={concretePBR}
              />
            )}

            {showThisLabel && (
              <Html position={[0, s.node_type === "overpass" ? 4.1 : 3.2, 0]} center distanceFactor={36}>
                <div
                  className={`px-2 py-0.5 rounded text-[10px] font-bold shadow whitespace-nowrap pointer-events-none border ${
                    isSelected
                      ? "bg-navy-800 text-white border-navy-900"
                      : s.has_discrepancy && showIssueHighlights
                      ? "bg-red-600 text-white border-red-700"
                      : "bg-white/95 text-navy-800 border-slate-300"
                  }`}
                >
                  {s.identifier}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
