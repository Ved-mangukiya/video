import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { getPBRTextures, getRadialGlowTexture } from '../three/proceduralPBR';
import { Prop3DType } from '../types';

export type { Prop3DType };

interface SceneProp3DProps {
  type?: Prop3DType;
  accent: string;
  time: number;
  position: [number, number, number];
  scale?: number;
  /** Optional subtle float amplitude (set 0 for grounded plinth showcase). */
  floatAmp?: number;
  /** Optional rotation speed multiplier. */
  spinSpeed?: number;
}

/** Shared helper generating a circle of [x, y, angle] positions */
function ringCoords(count: number, radius: number): Array<[number, number, number]> {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius, a];
  });
}

export const SceneProp3D: React.FC<SceneProp3DProps> = ({
  type = 'portal-rings',
  accent,
  time,
  position,
  scale = 1,
  floatAmp = 0.06,
  spinSpeed = 1,
}) => {
  const textures = useMemo(
    () => ({
      gold: getPBRTextures('brushed-gold', 1, 1, 256),
      bronze: getPBRTextures('dark-bronze', 1, 1, 256),
      titanium: getPBRTextures('brushed-titanium', 1, 1, 256),
      marble: getPBRTextures('dark-marble', 1, 1, 256),
      slate: getPBRTextures('obsidian-slate', 1, 1, 256),
      stone: getPBRTextures('travertine-stone', 1, 1, 256),
      leather: getPBRTextures('pebble-leather', 1, 1, 256),
      paper: getPBRTextures('cotton-paper', 1, 1, 256),
      walnut: getPBRTextures('smoked-walnut', 1, 1, 256),
      glow: getRadialGlowTexture(),
    }),
    []
  );

  // Heraldic beveled shield profile
  const shieldShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.74);
    s.lineTo(0.54, 0.52);
    s.quadraticCurveTo(0.56, -0.18, 0, -0.78);
    s.quadraticCurveTo(-0.56, -0.18, -0.54, 0.52);
    s.closePath();
    return s;
  }, []);

  const innerShieldShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.61);
    s.lineTo(0.43, 0.42);
    s.quadraticCurveTo(0.44, -0.16, 0, -0.63);
    s.quadraticCurveTo(-0.44, -0.16, -0.43, 0.42);
    s.closePath();
    return s;
  }, []);

  // Turned blown-glass hourglass bulb profile
  const hourglassBulbGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.032, 0.0),
      new THREE.Vector2(0.055, 0.06),
      new THREE.Vector2(0.14, 0.14),
      new THREE.Vector2(0.24, 0.28),
      new THREE.Vector2(0.27, 0.42),
      new THREE.Vector2(0.25, 0.54),
      new THREE.Vector2(0.18, 0.62),
      new THREE.Vector2(0.11, 0.64),
    ];
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  const rotY = (Math.sin(time * 0.75) * 0.26 + time * 0.34) * spinSpeed;
  const bob = Math.sin(time * 1.9) * floatAmp;

  const tickRing = useMemo(() => ringCoords(24, 0.62), []);
  const dialTicks = useMemo(() => ringCoords(12, 0.225), []);
  const archVoussoirs = useMemo(() => {
    return Array.from({ length: 11 }, (_, i) => {
      const a = (i / 10) * Math.PI;
      return { x: Math.cos(a) * 0.52, y: 0.34 + Math.sin(a) * 0.52, a: a - Math.PI / 2, isKey: i === 5 };
    });
  }, []);
  const tasselStrands = useMemo(() => ringCoords(8, 0.025), []);

  return (
    <group
      position={[position[0], position[1] + bob, position[2]]}
      scale={[scale, scale, scale]}
    >
      {/* ════════════════════════════════════════════════════════════════
          1. PORTAL RINGS — Precision Brass Armillary Astrolabe Sphere
         ════════════════════════════════════════════════════════════════ */}
      {type === 'portal-rings' && (
        <group rotation={[0.2, rotY, 0]}>
          {/* Outer meridian brass ring with chamfered profile */}
          <mesh castShadow>
            <torusGeometry args={[0.66, 0.042, 20, 64]} />
            <meshStandardMaterial
              map={textures.gold.map}
              normalMap={textures.gold.normalMap}
              roughnessMap={textures.gold.roughnessMap}
              metalness={0.95}
              roughness={0.2}
            />
          </mesh>

          {/* 24 engraved degree graduation ticks around outer meridian */}
          {tickRing.map(([x, y, a], i) => (
            <mesh
              key={i}
              position={[x * 0.99, y * 0.99, 0]}
              rotation={[0, 0, a]}
            >
              <boxGeometry args={[i % 3 === 0 ? 0.075 : 0.04, 0.014, 0.068]} />
              <meshStandardMaterial color="#2D2315" metalness={0.85} roughness={0.32} />
            </mesh>
          ))}

          {/* Equatorial pivot pins & hex nuts */}
          {[-0.66, 0.66].map((px) => (
            <mesh key={px} position={[px, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.045, 0.045, 0.14, 6]} />
              <meshStandardMaterial
                map={textures.bronze.map}
                metalness={0.88}
                roughness={0.28}
              />
            </mesh>
          ))}

          {/* Middle gimbal ring (anodized dark titanium + luminous edge) */}
          <mesh rotation={[Math.PI / 3.1, time * 0.55 * spinSpeed, 0.2]} castShadow>
            <torusGeometry args={[0.51, 0.032, 18, 56]} />
            <meshStandardMaterial
              map={textures.titanium.map}
              normalMap={textures.titanium.normalMap}
              roughnessMap={textures.titanium.roughnessMap}
              metalness={0.9}
              roughness={0.26}
            />
          </mesh>

          {/* Inner luminous telemetry gyro ring */}
          <mesh rotation={[-Math.PI / 4, -time * 0.85 * spinSpeed, Math.PI / 6]}>
            <torusGeometry args={[0.37, 0.018, 16, 48]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={2.3}
              toneMapped={false}
            />
          </mesh>

          {/* Frosted glass optical lens shell enclosing the core */}
          <mesh>
            <icosahedronGeometry args={[0.25, 2]} />
            <meshPhysicalMaterial
              color="#E0F2FE"
              transparent
              opacity={0.28}
              roughness={0.08}
              metalness={0.05}
              clearcoat={1}
              clearcoatRoughness={0.06}
              reflectivity={0.95}
              envMapIntensity={1.6}
            />
          </mesh>

          {/* Faceted glowing quartz/diamond core */}
          <mesh rotation={[time * 0.6, time * 0.9, 0]}>
            <octahedronGeometry args={[0.16, 0]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive={accent}
              emissiveIntensity={2.6}
              metalness={0.25}
              roughness={0.12}
              toneMapped={false}
            />
          </mesh>

          {/* Soft core bloom halo sprite */}
          <mesh>
            <planeGeometry args={[0.85, 0.85]} />
            <meshBasicMaterial
              map={textures.glow}
              color={accent}
              transparent
              opacity={0.45}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          2. DOCUMENT STACK — Archival Portfolio, Gold Gilding & Wax Seal
         ════════════════════════════════════════════════════════════════ */}
      {type === 'document-stack' && (
        <group rotation={[0.16, rotY * 0.55, -0.05]}>
          {/* Dark pebble-leather backing folio */}
          <RoundedBox
            args={[1.04, 1.28, 0.065]}
            radius={0.028}
            smoothness={4}
            position={[0.03, -0.02, -0.17]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={textures.leather.map}
              normalMap={textures.leather.normalMap}
              normalScale={new THREE.Vector2(0.85, 0.85)}
              roughnessMap={textures.leather.roughnessMap}
              roughness={0.62}
              metalness={0.08}
            />
          </RoundedBox>

          {/* Brass folio corner protectors */}
          {[
            [-0.47, 0.6, -0.135],
            [0.53, 0.6, -0.135],
            [-0.47, -0.64, -0.135],
            [0.53, -0.64, -0.135],
          ].map(([cx, cy, cz], i) => (
            <mesh key={i} position={[cx, cy, cz]}>
              <boxGeometry args={[0.1, 0.1, 0.025]} />
              <meshStandardMaterial
                map={textures.gold.map}
                metalness={0.95}
                roughness={0.22}
              />
            </mesh>
          ))}

          {/* Three fanned cotton-paper folios with gold-gilt edge strips */}
          {[0, 1, 2].map((idx) => (
            <group
              key={idx}
              position={[idx * 0.045 - 0.04, idx * 0.032 - 0.03, -idx * 0.052]}
              rotation={[0, 0, idx * -0.03]}
            >
              <RoundedBox args={[0.92, 1.16, 0.036]} radius={0.015} smoothness={3} castShadow receiveShadow>
                <meshStandardMaterial
                  map={textures.paper.map}
                  normalMap={textures.paper.normalMap}
                  normalScale={new THREE.Vector2(0.5, 0.5)}
                  roughnessMap={textures.paper.roughnessMap}
                  roughness={0.86}
                  metalness={0.04}
                />
              </RoundedBox>
              {/* Deckled metallic-gold right edge */}
              <mesh position={[0.462, 0, 0]}>
                <boxGeometry args={[0.01, 1.13, 0.032]} />
                <meshStandardMaterial
                  map={textures.gold.map}
                  metalness={0.92}
                  roughness={0.25}
                />
              </mesh>
            </group>
          ))}

          {/* Embossed luminous header rule & subtle typographic ink lines */}
          <mesh position={[-0.04, 0.4, 0.024]}>
            <boxGeometry args={[0.68, 0.05, 0.014]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={1.9}
              toneMapped={false}
            />
          </mesh>
          {[0.24, 0.14, 0.04, -0.06, -0.16, -0.28].map((ly, i) => (
            <mesh key={i} position={[i === 5 ? -0.18 : -0.04, ly, 0.02]}>
              <boxGeometry args={[i === 5 ? 0.36 : 0.66 - (i % 2) * 0.12, 0.022, 0.008]} />
              <meshStandardMaterial color="#334155" roughness={0.78} metalness={0.08} />
            </mesh>
          ))}

          {/* Sculpted Burgundy Melted Wax Seal + Raised Gold Medallion */}
          <group position={[0.24, -0.35, 0.035]}>
            {/* Organic poured wax outer rim */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.165, 0.18, 0.034, 24]} />
              <meshPhysicalMaterial
                color="#7F1D1D"
                roughness={0.26}
                metalness={0.08}
                clearcoat={0.7}
                clearcoatRoughness={0.22}
              />
            </mesh>
            {/* Satin ribbon tails beneath seal */}
            <mesh position={[-0.03, -0.2, -0.012]} rotation={[0, 0, 0.2]}>
              <boxGeometry args={[0.045, 0.22, 0.012]} />
              <meshStandardMaterial color="#991B1B" roughness={0.62} />
            </mesh>
            <mesh position={[0.035, -0.19, -0.012]} rotation={[0, 0, -0.25]}>
              <boxGeometry args={[0.045, 0.2, 0.012]} />
              <meshStandardMaterial color="#7F1D1D" roughness={0.62} />
            </mesh>
            {/* Raised stamped gold crest disc */}
            <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.115, 0.122, 0.018, 24]} />
              <meshStandardMaterial
                map={textures.gold.map}
                metalness={0.96}
                roughness={0.18}
              />
            </mesh>
          </group>

          {/* Luxury Fountain Pen resting diagonally across top right corner */}
          <group position={[0.35, 0.22, 0.06]} rotation={[0, 0, -0.38]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.024, 0.02, 0.72, 16]} />
              <meshPhysicalMaterial
                color="#0F172A"
                roughness={0.18}
                metalness={0.2}
                clearcoat={0.95}
                clearcoatRoughness={0.1}
              />
            </mesh>
            <mesh position={[0, 0.12, 0]}>
              <cylinderGeometry args={[0.027, 0.027, 0.055, 16]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
            </mesh>
            <mesh position={[0, -0.4, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.022, 0.12, 8]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.16} />
            </mesh>
          </group>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          3. SHIELD EMBLEM — Heraldic Vault Aegis with Rivets & Glass Core
         ════════════════════════════════════════════════════════════════ */}
      {type === 'shield-emblem' && (
        <group rotation={[0.08, rotY * 0.65, 0]}>
          {/* Outer Forged Brushed-Gold Rim Molding */}
          <mesh position={[0, 0, -0.075]} castShadow receiveShadow>
            <extrudeGeometry
              args={[
                shieldShape,
                { depth: 0.13, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.032, bevelSegments: 4 },
              ]}
            />
            <meshStandardMaterial
              map={textures.gold.map}
              normalMap={textures.gold.normalMap}
              roughnessMap={textures.gold.roughnessMap}
              metalness={0.95}
              roughness={0.21}
            />
          </mesh>

          {/* Inner Honed Obsidian-Marble Clearcoated Shield Face */}
          <mesh position={[0, 0.01, -0.02]} castShadow receiveShadow>
            <extrudeGeometry
              args={[
                innerShieldShape,
                { depth: 0.1, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 3 },
              ]}
            />
            <meshPhysicalMaterial
              map={textures.marble.map}
              normalMap={textures.marble.normalMap}
              normalScale={new THREE.Vector2(0.55, 0.55)}
              roughnessMap={textures.marble.roughnessMap}
              roughness={0.28}
              metalness={0.22}
              clearcoat={0.9}
              clearcoatRoughness={0.12}
            />
          </mesh>

          {/* 8 Perimeter Forged Brass Rivets */}
          {[
            [-0.44, 0.44],
            [0.44, 0.44],
            [0, 0.62],
            [-0.43, 0.06],
            [0.43, 0.06],
            [-0.27, -0.34],
            [0.27, -0.34],
            [0, -0.6],
          ].map(([rx, ry], i) => (
            <mesh key={i} position={[rx, ry, 0.095]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.026, 0.032, 0.03, 12]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
            </mesh>
          ))}

          {/* Recessed Brass Bezel Housing the Luminous Core */}
          <mesh position={[0, 0.06, 0.1]} castShadow>
            <torusGeometry args={[0.22, 0.032, 16, 36]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.18} />
          </mesh>

          {/* Luminous Faceted Crystal Core */}
          <mesh position={[0, 0.06, 0.11]} rotation={[0, time * 0.9 * spinSpeed, 0]}>
            <octahedronGeometry args={[0.16, 0]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive={accent}
              emissiveIntensity={2.8}
              toneMapped={false}
            />
          </mesh>

          {/* Domed Sapphire Protective Glass Lens */}
          <mesh position={[0, 0.06, 0.12]}>
            <sphereGeometry args={[0.2, 24, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial
              color={accent}
              transparent
              opacity={0.28}
              roughness={0.05}
              metalness={0.08}
              clearcoat={1}
              reflectivity={0.95}
            />
          </mesh>

          {/* Floating Orbital Guard Ring */}
          <mesh rotation={[Math.PI / 2.25, 0, time * 0.65 * spinSpeed]}>
            <torusGeometry args={[0.84, 0.02, 14, 64]} />
            <meshStandardMaterial
              map={textures.gold.map}
              metalness={0.95}
              roughness={0.2}
            />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          4. ACADEMIC CREST — Mortarboard, Articulated Tassel & Velvet Scroll
         ════════════════════════════════════════════════════════════════ */}
      {type === 'academic-crest' && (
        <group rotation={[0.14, rotY * 0.6, 0]}>
          {/* Smoked Walnut Museum Display Base */}
          <RoundedBox
            args={[1.05, 0.09, 0.62]}
            radius={0.02}
            smoothness={3}
            position={[0, -0.49, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              map={textures.walnut.map}
              normalMap={textures.walnut.normalMap}
              roughnessMap={textures.walnut.roughnessMap}
              roughness={0.42}
              metalness={0.08}
            />
          </RoundedBox>
          <mesh position={[0, -0.44, 0]}>
            <boxGeometry args={[0.98, 0.016, 0.56]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.94} roughness={0.2} />
          </mesh>

          {/* Angled Sculpted Mortarboard Cap */}
          <group position={[0, 0.24, 0]} rotation={[0.1, Math.PI / 4, -0.05]}>
            <RoundedBox args={[0.96, 0.05, 0.96]} radius={0.016} smoothness={3} castShadow>
              <meshStandardMaterial
                color="#0F1C36"
                normalMap={textures.paper.normalMap}
                normalScale={new THREE.Vector2(0.35, 0.35)}
                roughness={0.78}
                metalness={0.08}
              />
            </RoundedBox>
            {/* Gold braided edge trim */}
            <mesh position={[0, -0.026, 0]}>
              <boxGeometry args={[0.975, 0.012, 0.975]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.92} roughness={0.24} />
            </mesh>
            {/* Crown Brass Button */}
            <mesh position={[0, 0.036, 0]}>
              <cylinderGeometry args={[0.048, 0.048, 0.028, 20]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
            </mesh>
            {/* Cord crossing to corner */}
            <mesh position={[0.24, 0.036, 0.24]} rotation={[0, Math.PI / 4, Math.PI / 2]}>
              <cylinderGeometry args={[0.012, 0.012, 0.68, 10]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.9} roughness={0.28} />
            </mesh>
            {/* Articulated Multi-Strand Hanging Gold Tassel swaying deterministically */}
            <group
              position={[0.48, 0.02, 0.48]}
              rotation={[Math.sin(time * 2.1) * 0.08, 0, Math.cos(time * 1.7) * 0.08]}
            >
              <mesh position={[0, -0.14, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.28, 10]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.92} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.27, 0]}>
                <cylinderGeometry args={[0.026, 0.03, 0.05, 16]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.2} />
              </mesh>
              {tasselStrands.map(([sx, sz], i) => (
                <mesh key={i} position={[sx * 0.9, -0.36, sz * 0.9]}>
                  <cylinderGeometry args={[0.008, 0.01, 0.16, 6]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.34} />
                </mesh>
              ))}
            </group>
          </group>

          {/* Skull Cap Bowl with Gold Stitched Band */}
          <mesh position={[0, 0.05, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.34, 0.3, 28]} />
            <meshStandardMaterial color="#0A1428" roughness={0.76} metalness={0.12} />
          </mesh>
          <mesh position={[0, -0.075, 0]}>
            <torusGeometry args={[0.335, 0.016, 12, 32]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.94} roughness={0.22} />
          </mesh>

          {/* Rolled Cream Parchment Diploma Scroll + Crimson Ribbon + Brass Finials */}
          <group position={[0, -0.31, 0.06]} rotation={[0, 0.12, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.092, 0.092, 0.88, 28]} />
              <meshStandardMaterial
                map={textures.paper.map}
                normalMap={textures.paper.normalMap}
                roughnessMap={textures.paper.roughnessMap}
                color="#F5EAD0"
                roughness={0.72}
              />
            </mesh>
            {/* Hollow end finials */}
            {[-0.445, 0.445].map((fy) => (
              <mesh key={fy} position={[0, fy, 0]}>
                <torusGeometry args={[0.075, 0.018, 12, 24]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.2} />
              </mesh>
            ))}
            {/* Crimson satin ribbon wrap */}
            <mesh position={[0, 0, 0]}>
              <cylinderGeometry args={[0.098, 0.098, 0.12, 28]} />
              <meshPhysicalMaterial color="#991B1B" roughness={0.45} sheen={0.8} sheenColor="#FCA5A5" />
            </mesh>
          </group>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          5. ARCH PAVILION — Neoclassical Triumphal Rotunda Arch
         ════════════════════════════════════════════════════════════════ */}
      {type === 'arch-pavilion' && (
        <group rotation={[0.05, rotY * 0.45, 0]}>
          {/* Stepped Travertine Plinth Base */}
          <RoundedBox args={[1.38, 0.12, 0.62]} radius={0.02} smoothness={2} position={[0, -0.62, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.stone.map}
              normalMap={textures.stone.normalMap}
              roughnessMap={textures.stone.roughnessMap}
              roughness={0.84}
            />
          </RoundedBox>
          <RoundedBox args={[1.22, 0.08, 0.48]} radius={0.015} smoothness={2} position={[0, -0.52, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.marble.map}
              normalMap={textures.marble.normalMap}
              roughnessMap={textures.marble.roughnessMap}
              roughness={0.32}
            />
          </RoundedBox>

          {/* Twin Fluted Columns with Base Rings & Capitals */}
          {[-0.5, 0.5].map((cx) => (
            <group key={cx} position={[cx, -0.08, 0]}>
              <mesh position={[0, -0.35, 0]} castShadow>
                <boxGeometry args={[0.24, 0.1, 0.24]} />
                <meshStandardMaterial map={textures.stone.map} roughness={0.82} />
              </mesh>
              <mesh position={[0, -0.27, 0]}>
                <cylinderGeometry args={[0.095, 0.11, 0.06, 20]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.2} />
              </mesh>
              <mesh castShadow receiveShadow>
                <cylinderGeometry args={[0.078, 0.092, 0.72, 16]} />
                <meshStandardMaterial
                  map={textures.stone.map}
                  normalMap={textures.stone.normalMap}
                  roughnessMap={textures.stone.roughnessMap}
                  roughness={0.72}
                />
              </mesh>
              <mesh position={[0, 0.36, 0]}>
                <cylinderGeometry args={[0.115, 0.082, 0.07, 20]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0.42, 0]} castShadow>
                <boxGeometry args={[0.24, 0.07, 0.24]} />
                <meshStandardMaterial map={textures.bronze.map} metalness={0.85} roughness={0.32} />
              </mesh>
            </group>
          ))}

          {/* Semicircular Coffered Bronze Arch + Radiating Brass Voussoir Keystones */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <torusGeometry args={[0.5, 0.072, 18, 42, Math.PI]} />
            <meshStandardMaterial
              map={textures.bronze.map}
              normalMap={textures.bronze.normalMap}
              metalness={0.86}
              roughness={0.28}
            />
          </mesh>
          {archVoussoirs.map((v, idx) => (
            <mesh key={idx} position={[v.x, v.y, 0]} rotation={[0, 0, v.a]} castShadow>
              <boxGeometry args={[v.isKey ? 0.11 : 0.075, v.isKey ? 0.16 : 0.11, v.isKey ? 0.18 : 0.15]} />
              <meshStandardMaterial
                map={textures.gold.map}
                metalness={0.95}
                roughness={0.2}
              />
            </mesh>
          ))}

          {/* Central Pedestal + Luminous Suspended Beacon Orb */}
          <mesh position={[0, -0.34, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.13, 0.28, 16]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.94} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.08 + Math.sin(time * 2.4) * 0.03, 0]}>
            <sphereGeometry args={[0.13, 28, 28]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive={accent}
              emissiveIntensity={2.8}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0.08 + Math.sin(time * 2.4) * 0.03, 0]}>
            <torusGeometry args={[0.21, 0.014, 12, 36]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.18} />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          6. PASSPORT COMPASS — Stitched Leather Folio & Marine Compass
         ════════════════════════════════════════════════════════════════ */}
      {type === 'passport-compass' && (
        <group rotation={[0.18, rotY * 0.65, 0]}>
          {/* Pebble-grained navy leather cover */}
          <RoundedBox args={[0.84, 1.12, 0.11]} radius={0.038} smoothness={4} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.leather.map}
              normalMap={textures.leather.normalMap}
              normalScale={new THREE.Vector2(0.9, 0.9)}
              roughnessMap={textures.leather.roughnessMap}
              roughness={0.58}
              metalness={0.1}
            />
          </RoundedBox>
          {/* Gilded page block protruding along right side */}
          <mesh position={[0.39, 0, 0]}>
            <boxGeometry args={[0.055, 1.04, 0.075]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.92} roughness={0.24} />
          </mesh>
          {/* Clean mitered gold border molding bars */}
          <mesh position={[0, 0.49, 0.058]}>
            <boxGeometry args={[0.72, 0.016, 0.008]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.49, 0.058]}>
            <boxGeometry args={[0.72, 0.016, 0.008]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.22} />
          </mesh>
          <mesh position={[-0.352, 0, 0.058]}>
            <boxGeometry args={[0.016, 0.996, 0.008]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.22} />
          </mesh>
          <mesh position={[0.352, 0, 0.058]}>
            <boxGeometry args={[0.016, 0.996, 0.008]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.22} />
          </mesh>

          {/* Inset Marine Brass Compass */}
          <group position={[0, 0.08, 0.08]}>
            {/* Outer knurled brass bezel */}
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.29, 0.31, 0.07, 32]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.19} />
            </mesh>
            {/* Dark enamel dial face */}
            <mesh position={[0, 0, 0.028]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.255, 0.255, 0.018, 32]} />
              <meshStandardMaterial color="#09152B" roughness={0.28} metalness={0.35} />
            </mesh>
            {/* 12 cardinal & hour graduation ticks */}
            {dialTicks.map(([tx, ty, a], idx) => (
              <mesh key={idx} position={[tx * 0.88, ty * 0.88, 0.04]} rotation={[0, 0, a]}>
                <boxGeometry args={[idx % 3 === 0 ? 0.05 : 0.028, idx % 3 === 0 ? 0.018 : 0.01, 0.008]} />
                <meshStandardMaterial color="#F5D78E" metalness={0.92} roughness={0.22} />
              </mesh>
            ))}
            {/* Balanced oscillating diamond compass needle */}
            <group
              position={[0, 0, 0.046]}
              rotation={[0, 0, Math.sin(time * 1.45) * 0.72 + time * 0.35 * spinSpeed]}
            >
              <mesh position={[0, 0.085, 0]}>
                <coneGeometry args={[0.042, 0.19, 4]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={2.1}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[0, -0.085, 0]} rotation={[0, 0, Math.PI]}>
                <coneGeometry args={[0.042, 0.19, 4]} />
                <meshStandardMaterial map={textures.titanium.map} metalness={0.92} roughness={0.22} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.032, 0.032, 0.022, 16]} />
                <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.16} />
              </mesh>
            </group>
            {/* Crystal watch glass dome */}
            <mesh position={[0, 0, 0.042]}>
              <sphereGeometry args={[0.258, 28, 20, 0, Math.PI * 2, 0, 0.55]} />
              <meshPhysicalMaterial
                color="#E0F2FE"
                transparent
                opacity={0.22}
                roughness={0.04}
                metalness={0.05}
                clearcoat={1}
                reflectivity={1}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          7. GROWTH BARS — Crystal & Brushed-Brass Kinetic Spire Graph
         ════════════════════════════════════════════════════════════════ */}
      {type === 'growth-bars' && (
        <group rotation={[0.1, rotY * 0.5, 0]}>
          {/* Stepped marble & brass display plinth */}
          <RoundedBox args={[1.24, 0.09, 0.48]} radius={0.02} smoothness={3} position={[0, -0.56, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial
              map={textures.marble.map}
              normalMap={textures.marble.normalMap}
              roughnessMap={textures.marble.roughnessMap}
              roughness={0.24}
              clearcoat={0.85}
            />
          </RoundedBox>
          <mesh position={[0, -0.51, 0]}>
            <boxGeometry args={[1.18, 0.015, 0.42]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.2} />
          </mesh>

          {[0.38, 0.58, 0.82, 1.12].map((h, idx) => {
            const x = (idx - 1.5) * 0.27;
            const pulse = 0.94 + Math.sin(time * 2.2 - idx * 0.5) * 0.06;
            const barH = h * pulse;
            const isHero = idx === 3;
            return (
              <group key={idx} position={[x, barH / 2 - 0.5, 0]}>
                {/* Brushed titanium structural rear casing */}
                <RoundedBox args={[0.19, barH, 0.19]} radius={0.024} smoothness={3} castShadow receiveShadow>
                  <meshStandardMaterial
                    map={isHero ? textures.gold.map : textures.titanium.map}
                    normalMap={isHero ? textures.gold.normalMap : textures.titanium.normalMap}
                    roughnessMap={isHero ? textures.gold.roughnessMap : textures.titanium.roughnessMap}
                    metalness={0.92}
                    roughness={0.24}
                  />
                </RoundedBox>
                {/* Luminous inner optical core strip */}
                <mesh position={[0, 0, 0.096]}>
                  <boxGeometry args={[0.075, barH * 0.86, 0.016]} />
                  <meshStandardMaterial
                    color={isHero ? '#FFE082' : accent}
                    emissive={isHero ? '#F59E0B' : accent}
                    emissiveIntensity={isHero ? 2.4 : 1.75}
                    toneMapped={false}
                  />
                </mesh>
                {/* Crown brass cap plate */}
                <mesh position={[0, barH / 2 + 0.018, 0]} castShadow>
                  <boxGeometry args={[0.215, 0.036, 0.215]} />
                  <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          8. TERRACE LAMP — Heritage Architectural Lantern & Edison Bulb
         ════════════════════════════════════════════════════════════════ */}
      {type === 'terrace-lamp' && (
        <group rotation={[0, rotY * 0.35, 0]}>
          {/* Tiered hexagonal cast-bronze plinth */}
          <mesh position={[0, -0.58, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.22, 0.3, 0.14, 6]} />
            <meshStandardMaterial map={textures.bronze.map} normalMap={textures.bronze.normalMap} metalness={0.84} roughness={0.34} />
          </mesh>
          <mesh position={[0, -0.48, 0]}>
            <cylinderGeometry args={[0.14, 0.2, 0.08, 12]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.94} roughness={0.22} />
          </mesh>
          {/* Tapered fluted bronze post */}
          <mesh position={[0, -0.1, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.062, 0.72, 14]} />
            <meshStandardMaterial map={textures.bronze.map} metalness={0.86} roughness={0.3} />
          </mesh>
          {/* Decorative collar rings */}
          {[-0.22, 0.12, 0.28].map((ry) => (
            <mesh key={ry} position={[0, ry, 0]}>
              <torusGeometry args={[0.062, 0.014, 10, 20]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.95} roughness={0.2} />
            </mesh>
          ))}
          {/* Four-sided lantern cage base + corner mullions */}
          <mesh position={[0, 0.3, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.12, 0.06, 4]} />
            <meshStandardMaterial map={textures.bronze.map} metalness={0.86} roughness={0.3} />
          </mesh>
          {[
            [-0.12, -0.12],
            [0.12, -0.12],
            [-0.12, 0.12],
            [0.12, 0.12],
          ].map(([mx, mz], i) => (
            <mesh key={i} position={[mx, 0.48, mz]}>
              <boxGeometry args={[0.022, 0.34, 0.022]} />
              <meshStandardMaterial map={textures.bronze.map} metalness={0.88} roughness={0.28} />
            </mesh>
          ))}
          {/* Clear glass enclosure */}
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[0.23, 0.32, 0.23]} />
            <meshPhysicalMaterial
              color="#FFFBEB"
              transparent
              opacity={0.22}
              roughness={0.08}
              clearcoat={1}
              reflectivity={0.95}
            />
          </mesh>
          {/* Warm glowing Edison bulb */}
          <mesh position={[0, 0.48, 0]}>
            <sphereGeometry args={[0.075, 24, 24]} />
            <meshStandardMaterial
              color="#FFF8DC"
              emissive="#F59E0B"
              emissiveIntensity={3.6}
              toneMapped={false}
            />
          </mesh>
          {/* Soft warm halo bloom sprite */}
          <mesh position={[0, 0.48, 0]}>
            <planeGeometry args={[0.92, 0.92]} />
            <meshBasicMaterial
              map={textures.glow}
              color="#FBBF24"
              transparent
              opacity={0.45}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Peaked copper dome roof + brass finial spire */}
          <mesh position={[0, 0.69, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.24, 0.16, 4]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.94} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0.82, 0]}>
            <coneGeometry args={[0.032, 0.12, 12]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          9. SERVER MONOLITH (New) — Glass-Front Diagnostic Blade Rack
         ════════════════════════════════════════════════════════════════ */}
      {type === 'server-monolith' && (
        <group rotation={[0.08, rotY * 0.5, 0]}>
          <RoundedBox args={[0.82, 1.28, 0.62]} radius={0.035} smoothness={3} castShadow receiveShadow>
            <meshStandardMaterial
              map={textures.slate.map}
              normalMap={textures.slate.normalMap}
              roughnessMap={textures.slate.roughnessMap}
              metalness={0.78}
              roughness={0.34}
            />
          </RoundedBox>
          {/* Corner brushed titanium structural rails */}
          {[-0.39, 0.39].map((rx) => (
            <mesh key={rx} position={[rx, 0, 0.3]} castShadow>
              <boxGeometry args={[0.055, 1.24, 0.045]} />
              <meshStandardMaterial map={textures.titanium.map} metalness={0.92} roughness={0.24} />
            </mesh>
          ))}
          {/* 7 Stacked rack blade trays with live status fiber LEDs */}
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
            const by = 0.45 - idx * 0.15;
            const pulse = 0.5 + 0.5 * Math.sin(time * 3.8 + idx * 1.17);
            return (
              <group key={idx} position={[0, by, 0.285]}>
                <mesh>
                  <boxGeometry args={[0.7, 0.11, 0.04]} />
                  <meshStandardMaterial color="#0A1220" metalness={0.75} roughness={0.36} />
                </mesh>
                {/* Status LED bar */}
                <mesh position={[-0.22, 0, 0.024]}>
                  <boxGeometry args={[0.16, 0.018, 0.01]} />
                  <meshStandardMaterial
                    color={idx === 2 ? '#D4AF37' : accent}
                    emissive={idx === 2 ? '#D4AF37' : accent}
                    emissiveIntensity={1.4 + pulse * 1.4}
                    toneMapped={false}
                  />
                </mesh>
                {/* Fiber port array */}
                {[0.05, 0.13, 0.21, 0.29].map((fx, fi) => (
                  <mesh key={fi} position={[fx, 0, 0.024]}>
                    <boxGeometry args={[0.042, 0.032, 0.012]} />
                    <meshStandardMaterial
                      color="#1E293B"
                      emissive={fi % 2 === 0 && pulse > 0.45 ? accent : '#000000'}
                      emissiveIntensity={1.5}
                    />
                  </mesh>
                ))}
              </group>
            );
          })}
          {/* Tempered smoked glass front door */}
          <mesh position={[0, 0, 0.33]}>
            <boxGeometry args={[0.75, 1.2, 0.016]} />
            <meshPhysicalMaterial
              color="#93C5FD"
              transparent
              opacity={0.14}
              roughness={0.05}
              clearcoat={1}
              reflectivity={0.95}
            />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          10. HOURGLASS CHRONOS (New) — Brass Frame & Blown-Glass Sand Stream
         ════════════════════════════════════════════════════════════════ */}
      {type === 'hourglass-chronos' && (
        <group rotation={[0.1, rotY * 0.6, Math.sin(time * 0.7) * 0.05]}>
          {/* Top & Bottom Turned Brass Plates */}
          {[-0.64, 0.64].map((py) => (
            <mesh key={py} position={[0, py, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.38, 0.4, 0.075, 32]} />
              <meshStandardMaterial map={textures.gold.map} normalMap={textures.gold.normalMap} metalness={0.95} roughness={0.2} />
            </mesh>
          ))}
          {/* 3 Sculpted Brass Tension Pillars */}
          {ringCoords(3, 0.33).map(([px, pz], i) => (
            <mesh key={i} position={[px, 0, pz]} castShadow>
              <cylinderGeometry args={[0.022, 0.022, 1.24, 16]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.2} />
            </mesh>
          ))}
          {/* Upper & Lower Blown-Glass Lathe Bulbs */}
          <mesh geometry={hourglassBulbGeo} position={[0, 0, 0]}>
            <meshPhysicalMaterial
              color="#E0F2FE"
              transparent
              opacity={0.24}
              roughness={0.05}
              clearcoat={1}
              reflectivity={0.98}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={hourglassBulbGeo} position={[0, 0, 0]} rotation={[Math.PI, 0, 0]}>
            <meshPhysicalMaterial
              color="#E0F2FE"
              transparent
              opacity={0.24}
              roughness={0.05}
              clearcoat={1}
              reflectivity={0.98}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Glowing Golden Sand Mounds & Live Falling Sand Stream */}
          <mesh position={[0, -0.5, 0]}>
            <coneGeometry args={[0.21, 0.24, 24]} />
            <meshStandardMaterial
              color="#FDE68A"
              emissive="#D97706"
              emissiveIntensity={1.25}
              roughness={0.8}
            />
          </mesh>
          <mesh position={[0, 0.26, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.17, 0.18, 24]} />
            <meshStandardMaterial
              color="#FDE68A"
              emissive="#D97706"
              emissiveIntensity={1.35}
              roughness={0.8}
            />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.009, 0.012, 0.56, 8]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive="#FBBF24"
              emissiveIntensity={2.6}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          11. TELESCOPE LENS (New) — Precision Apochromatic Brass Optic Barrel
         ════════════════════════════════════════════════════════════════ */}
      {type === 'telescope-lens' && (
        <group rotation={[0.12, rotY * 0.55, 0.04]}>
          {/* Main brushed titanium optical tube (aligned along Z axis) */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.34, 0.31, 0.92, 32]} />
            <meshStandardMaterial
              map={textures.titanium.map}
              normalMap={textures.titanium.normalMap}
              roughnessMap={textures.titanium.roughnessMap}
              metalness={0.9}
              roughness={0.28}
            />
          </mesh>
          {/* Brass knurled aperture rings */}
          {[-0.36, 0.0, 0.42].map((rz, i) => (
            <mesh key={i} position={[0, 0, rz]}>
              <torusGeometry args={[0.325 + i * 0.015, 0.032, 16, 44]} />
              <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
            </mesh>
          ))}
          {/* Dark anodized inner baffle collar */}
          <mesh position={[0, 0, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.315, 0.315, 0.06, 32, 1, true]} />
            <meshStandardMaterial color="#0A101C" metalness={0.65} roughness={0.5} side={THREE.DoubleSide} />
          </mesh>
          {/* Multi-coated curved sapphire objective glass element */}
          <mesh position={[0, 0, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.32, 32, 20, 0, Math.PI * 2, 0, 0.62]} />
            <meshPhysicalMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={0.42}
              transparent
              opacity={0.76}
              roughness={0.04}
              metalness={0.2}
              clearcoat={1}
              reflectivity={1}
              envMapIntensity={1.8}
            />
          </mesh>
          {/* Inner glowing iris ring */}
          <mesh position={[0, 0, 0.4]}>
            <torusGeometry args={[0.24, 0.014, 12, 36]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.4} toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* ════════════════════════════════════════════════════════════════
          12. GLOBE TELEMETRY (New) — Tilted Meridian Globe & Orbital Arcs
         ════════════════════════════════════════════════════════════════ */}
      {type === 'globe-telemetry' && (
        <group rotation={[0.1, rotY * 0.45, 0]}>
          {/* Outer fixed brass meridian cradle */}
          <mesh castShadow>
            <torusGeometry args={[0.64, 0.034, 18, 56]} />
            <meshStandardMaterial map={textures.gold.map} metalness={0.96} roughness={0.18} />
          </mesh>
          {/* Tilted spinning ocean/marble sphere */}
          <group rotation={[0.22, time * 0.42 * spinSpeed, 0.28]}>
            <mesh castShadow>
              <sphereGeometry args={[0.48, 40, 32]} />
              <meshPhysicalMaterial
                map={textures.marble.map}
                normalMap={textures.marble.normalMap}
                roughnessMap={textures.marble.roughnessMap}
                roughness={0.26}
                metalness={0.35}
                clearcoat={0.92}
                clearcoatRoughness={0.12}
              />
            </mesh>
            {/* Glowing latitude/longitude geodesic cage */}
            <mesh>
              <sphereGeometry args={[0.495, 16, 10]} />
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={0.85}
                wireframe
                transparent
                opacity={0.48}
              />
            </mesh>
          </group>
          {/* Elevated satellite orbital arc + glowing beacon node */}
          <group rotation={[0.68, -time * 0.7 * spinSpeed, 0.35]}>
            <mesh>
              <torusGeometry args={[0.78, 0.012, 10, 64]} />
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0.78, 0, 0]}>
              <sphereGeometry args={[0.048, 16, 16]} />
              <meshStandardMaterial color="#FFFFFF" emissive={accent} emissiveIntensity={3.0} toneMapped={false} />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
};
