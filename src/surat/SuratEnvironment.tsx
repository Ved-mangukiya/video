import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Environment, Lightformer, RoundedBox } from '@react-three/drei';
import { StickmanNPC } from './SuratCharacters';
import { AutoRickshawGJ05, CommuterScooter, ParkedSedan } from './SuratVehicles';
import {
  createChaiInteriorTexture,
  createNeemFoliageTexture,
  createRoadSignTexture,
  createShopSignTexture,
  createSkylineFacadeTexture,
  createWindowInteriorTexture,
  getContactShadowTexture,
  getSuratPBR,
} from './suratTextures';

/**
 * Subtle Natural Daylight Image-Based Lighting (Oppenheimer-inspired)
 * Gives car paint, windshields, chrome rims, and aluminum window frames
 * realistic sky and concrete bounce reflections without artificial glow.
 */
const NaturalDaylightIBL: React.FC = () => (
  <Environment resolution={128} frames={1} environmentIntensity={0.62}>
    <Lightformer form="rect" intensity={1.8} position={[0, 18, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#B8CBE0" />
    <Lightformer form="circle" intensity={3.2} position={[22, 14, 10]} scale={10} color="#FFE4B5" />
    <Lightformer form="rect" intensity={0.9} position={[-20, 6, -5]} rotation={[0, Math.PI / 2, 0]} scale={[30, 12, 1]} color="#D8CFC2" />
    <Lightformer form="rect" intensity={0.55} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#6E6356" />
  </Environment>
);

/**
 * Physical-style Rayleigh/Mie Late-Afternoon Sky Dome (GLSL)
 * Warm dusty horizon haze fading naturally to restrained desaturated slate-blue zenith.
 */
const NaturalSkyDome: React.FC = () => {
  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color('#6684A4') },
      uMid: { value: new THREE.Color('#A6B5C2') },
      uHorizon: { value: new THREE.Color('#E3D5BD') },
      uSunDir: { value: new THREE.Vector3(24, 15, 10).normalize() },
      uSunColor: { value: new THREE.Color('#FFF0D1') },
    }),
    []
  );

  return (
    <mesh position={[0, 0, -25]} renderOrder={-10}>
      <sphereGeometry args={[175, 32, 24]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 uZenith;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
            col = mix(col, uZenith, smoothstep(0.22, 0.88, h));
            // Subtle Mie atmospheric solar glow
            float sd = max(0.0, dot(normalize(vDir), uSunDir));
            col += uSunColor * pow(sd, 9.0) * 0.22;
            col += vec3(1.0, 0.96, 0.88) * pow(sd, 120.0) * 0.45;
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

/** Recessed authentic Indian window with dark frame, interior depth curtain texture, glass pane & chhajja sun-hood */
const SuratWindow: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  variant?: number;
  hasShutters?: boolean;
  hasHood?: boolean;
  hoodColor?: string;
}> = ({
  position,
  rotationY = 0,
  width = 1.35,
  height = 1.55,
  variant = 0,
  hasShutters = false,
  hasHood = true,
  hoodColor = '#C6B9A3',
}) => {
  const winTex = useMemo(() => createWindowInteriorTexture(variant), [variant]);
  const teak = useMemo(() => getSuratPBR('teak-wood', 1, 1, 128), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Recessed dark window interior with curtains */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[width - 0.14, height - 0.14]} />
        <meshStandardMaterial map={winTex} roughness={0.75} />
      </mesh>
      {/* Subtle reflective glass pane */}
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[width - 0.12, height - 0.12]} />
        <meshPhysicalMaterial
          color="#A6B4BE"
          transparent
          opacity={0.22}
          roughness={0.08}
          metalness={0.18}
          clearcoat={0.9}
          reflectivity={0.85}
        />
      </mesh>
      {/* Outer window frame bars */}
      <mesh position={[0, height / 2 - 0.04, 0.07]} castShadow>
        <boxGeometry args={[width, 0.08, 0.12]} />
        <meshStandardMaterial color="#342C24" roughness={0.72} />
      </mesh>
      <mesh position={[0, -height / 2 + 0.04, 0.08]} castShadow>
        <boxGeometry args={[width + 0.08, 0.09, 0.18]} />
        <meshStandardMaterial color={hoodColor} roughness={0.88} />
      </mesh>
      {[-width / 2 + 0.04, 0, width / 2 - 0.04].map((mx) => (
        <mesh key={mx} position={[mx, 0, 0.065]}>
          <boxGeometry args={[mx === 0 ? 0.045 : 0.075, height, mx === 0 ? 0.05 : 0.11]} />
          <meshStandardMaterial color="#342C24" roughness={0.72} />
        </mesh>
      ))}
      {/* Optional open wooden louvered shutters (Kshetrapal Sheri heritage character) */}
      {hasShutters &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (width / 2 + 0.2), 0, 0.14]}
            rotation={[0, side * -0.42, 0]}
            castShadow
          >
            <boxGeometry args={[0.38, height - 0.08, 0.045]} />
            <meshStandardMaterial
              map={teak.map}
              normalMap={teak.normalMap}
              roughnessMap={teak.roughnessMap}
              roughness={0.72}
            />
          </mesh>
        ))}
      {/* Classic Indian concrete chhajja weather sun-hood casting crisp shadows */}
      {hasHood && (
        <mesh position={[0, height / 2 + 0.08, 0.24]} castShadow receiveShadow>
          <boxGeometry args={[width + 0.34, 0.085, 0.48]} />
          <meshStandardMaterial color={hoodColor} roughness={0.88} />
        </mesh>
      )}
    </group>
  );
};

/**
 * Hero Building 1 (West / Left): Old Surat Heritage Art-Deco House
 * Inspired by Kshetrapal Sheri & Chakawala Sheri:
 * cream lime-plaster, carved teak balcony balustrades, sunray sill accents,
 * louvered shutters, Mangalore-tiled sloping eave awning, rooftop pots & parapet.
 */
const KshetrapalHeritageHouse: React.FC = () => {
  const cream = useMemo(() => getSuratPBR('plaster-cream', 2, 2, 256), []);
  const brick = useMemo(() => getSuratPBR('brick-weathered', 3, 1, 256), []);
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 256), []);
  const tiles = useMemo(() => getSuratPBR('mangalore-tiles', 4, 1, 256), []);
  const signTex = useMemo(
    () => createShopSignTexture('SHETH HOUSE', 'EST. 1938 · KSHETRAPAL', '#2A332E', '#EAE2D2', '#C2A36B'),
    []
  );

  // Facade faces +X toward street from x = -8.6
  return (
    <group name="Building_KshetrapalHeritage" position={[-12.6, 0.16, 1.2]}>
      {/* Main building mass (width along Z = 11.4, depth along X = 8.0, height = 10.6m) */}
      <mesh position={[0, 5.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[8.0, 10.6, 11.4]} />
        <meshStandardMaterial
          map={cream.map}
          normalMap={cream.normalMap}
          roughnessMap={cream.roughnessMap}
          roughness={0.9}
        />
      </mesh>
      {/* Exposed weathered brick base plinth */}
      <mesh position={[4.02, 0.45, 0]} receiveShadow>
        <boxGeometry args={[0.16, 0.9, 11.42]} />
        <meshStandardMaterial map={brick.map} normalMap={brick.normalMap} roughnessMap={brick.roughnessMap} roughness={0.92} />
      </mesh>
      {/* Molded Art-Deco horizontal stucco floor cornices */}
      {[3.45, 6.9, 10.45].map((cy, i) => (
        <mesh key={i} position={[4.08, cy, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.32, i === 2 ? 0.34 : 0.22, 11.55]} />
          <meshStandardMaterial color="#C8BBA2" roughness={0.88} />
        </mesh>
      ))}
      {/* Ground-floor carved teak double entrance doors & steps */}
      <group position={[4.01, 1.4, -1.8]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[2.1, 2.55, 0.14]} />
          <meshStandardMaterial map={teak.map} normalMap={teak.normalMap} roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.38, 0.12]}>
          <boxGeometry args={[2.45, 0.22, 0.34]} />
          <meshStandardMaterial color="#B5A68C" roughness={0.88} />
        </mesh>
        {/* Heritage painted nameplate */}
        <mesh position={[0, 1.88, 0.08]}>
          <planeGeometry args={[2.3, 0.56]} />
          <meshStandardMaterial map={signTex} roughness={0.62} />
        </mesh>
      </group>
      {/* Stone entrance steps seated cleanly on footpath */}
      <mesh position={[4.35, 0.15, -1.8]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.3, 2.5]} />
        <meshStandardMaterial color="#AEA28D" roughness={0.9} />
      </mesh>
      {/* Mangalore-tiled sloping heritage eave awning over ground floor */}
      <mesh position={[4.68, 3.22, 0]} rotation={[0, 0, -0.34]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.1, 11.2]} />
        <meshStandardMaterial map={tiles.map} normalMap={tiles.normalMap} roughnessMap={tiles.roughnessMap} roughness={0.86} />
      </mesh>
      {/* Ground floor flanked louvered windows */}
      <SuratWindow position={[4.0, 1.85, 2.8]} rotationY={Math.PI / 2} width={1.45} height={1.65} variant={0} hasShutters hasHood={false} />
      <SuratWindow position={[4.0, 1.85, -4.5]} rotationY={Math.PI / 2} width={1.3} height={1.55} variant={2} hasShutters hasHood={false} />

      {/* First Floor Cantilevered Balcony with Turned Dark Teakwood Railings */}
      <group position={[4.55, 3.65, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.16, 8.6]} />
          <meshStandardMaterial color="#C8BBA2" roughness={0.88} />
        </mesh>
        {/* Top wooden handrail */}
        <mesh position={[0.52, 0.96, 0]} castShadow>
          <boxGeometry args={[0.09, 0.08, 8.6]} />
          <meshStandardMaterial map={teak.map} roughness={0.72} />
        </mesh>
        {/* Bottom rail */}
        <mesh position={[0.52, 0.16, 0]}>
          <boxGeometry args={[0.08, 0.08, 8.6]} />
          <meshStandardMaterial map={teak.map} roughness={0.72} />
        </mesh>
        {/* Vertical turned wooden balusters */}
        {Array.from({ length: 28 }, (_, idx) => (
          <mesh key={idx} position={[0.52, 0.56, -4.1 + idx * 0.304]} castShadow>
            <cylinderGeometry args={[0.022, 0.026, 0.78, 8]} />
            <meshStandardMaterial map={teak.map} roughness={0.74} />
          </mesh>
        ))}
        {/* Carved timber awning posts rising to second-floor cornice */}
        {[-4.1, -1.35, 1.35, 4.1].map((pz) => (
          <mesh key={pz} position={[0.5, 1.65, pz]} castShadow>
            <boxGeometry args={[0.12, 3.25, 0.12]} />
            <meshStandardMaterial map={teak.map} roughness={0.72} />
          </mesh>
        ))}
      </group>
      {/* First & Second Floor Windows */}
      {[-3.2, 0, 3.2].map((wz, i) => (
        <React.Fragment key={wz}>
          <SuratWindow position={[4.0, 5.15, wz]} rotationY={Math.PI / 2} width={1.38} height={1.8} variant={i} hasShutters />
          <SuratWindow position={[4.0, 8.65, wz]} rotationY={Math.PI / 2} width={1.25} height={1.45} variant={i + 1} hasShutters={i === 1} />
        </React.Fragment>
      ))}
      {/* Rooftop terracotta water-storage parapet accent & stair bulkhead */}
      <mesh position={[-1.2, 11.4, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 1.6, 2.8]} />
        <meshStandardMaterial color="#C8BBA2" roughness={0.9} />
      </mesh>
      <mesh position={[3.6, 10.95, 3.2]} castShadow>
        <cylinderGeometry args={[0.48, 0.48, 0.98, 16]} />
        <meshStandardMaterial color="#2C2E30" roughness={0.68} />
      </mesh>
    </group>
  );
};

/**
 * Hero Building 2 (West / Left): Corner Tapi Chai House & Surat Looms Arcade
 * Warm ochre stucco, striped muted canvas café awning casting real shadows,
 * half-open corrugated rolling shutter, outdoor teak café seating & kettle.
 */
const TapiChaiArcade: React.FC = () => {
  const ochre = useMemo(() => getSuratPBR('plaster-ochre', 2, 2, 256), []);
  const concrete = useMemo(() => getSuratPBR('raw-concrete', 2, 1, 256), []);
  const shutter = useMemo(() => getSuratPBR('rolling-shutter', 1, 1, 256), []);
  const awning = useMemo(() => getSuratPBR('striped-awning', 3, 1, 256), []);
  const teak = useMemo(() => getSuratPBR('teak-wood', 1, 1, 128), []);
  const chaiSign = useMemo(
    () => createShopSignTexture('TAPI CHAI HOUSE', 'MASALA TEA & SNACKS · EST. 1988', '#3F2B21', '#EFE7D6', '#C89B4B'),
    []
  );
  const chaiInterior = useMemo(() => createChaiInteriorTexture(), []);
  const loomsSign = useMemo(
    () => createShopSignTexture('SURAT LOOMS', 'FINE COTTON & SILK TEXTILES', '#263638', '#EFEAE0', '#BFA373'),
    []
  );

  return (
    <group name="Building_TapiChaiArcade" position={[-12.6, 0.16, -9.8]}>
      {/* Main G+2 ochre-plaster commercial-residential structure */}
      <mesh position={[0, 5.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[8.0, 10.2, 10.6]} />
        <meshStandardMaterial map={ochre.map} normalMap={ochre.normalMap} roughnessMap={ochre.roughnessMap} roughness={0.9} />
      </mesh>
      {/* Concrete structural fascia beams */}
      {[3.4, 6.8, 10.05].map((by) => (
        <mesh key={by} position={[4.08, by, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.26, 0.24, 10.7]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} roughness={0.88} />
        </mesh>
      ))}
      {/* Ground Floor Left Bay: Tapi Chai House inhabited warm recess */}
      <mesh position={[4.01, 1.35, 2.3]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[4.4, 2.6]} />
        <meshStandardMaterial map={chaiInterior} roughness={0.85} />
      </mesh>
      {/* Painted Chai House Signboard */}
      <mesh position={[4.1, 3.02, 2.3]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[4.3, 0.85, 0.1]} />
        <meshStandardMaterial map={chaiSign} roughness={0.62} />
      </mesh>
      {/* Striped Canvas Café Awning casting crisp afternoon shadow */}
      <mesh position={[4.95, 2.52, 2.3]} rotation={[0, 0, -0.32]} castShadow receiveShadow>
        <boxGeometry args={[1.95, 0.06, 4.5]} />
        <meshStandardMaterial map={awning.map} normalMap={awning.normalMap} roughness={0.92} />
      </mesh>
      {/* Awning thin iron support struts */}
      {[0.25, 4.35].map((sz) => (
        <mesh key={sz} position={[5.68, 1.22, sz]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 2.44, 8]} />
          <meshStandardMaterial color="#2C2D2E" metalness={0.75} roughness={0.48} />
        </mesh>
      ))}

      {/* Ground Floor Right Bay: Surat Looms with half-open corrugated rolling shutter */}
      <mesh position={[4.02, 1.5, -2.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[4.0, 2.4]} />
        <meshStandardMaterial color="#222726" roughness={0.9} />
      </mesh>
      <mesh position={[4.05, 1.95, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[0.06, 1.55, 4.05]} />
        <meshStandardMaterial map={shutter.map} normalMap={shutter.normalMap} roughnessMap={shutter.roughnessMap} metalness={0.62} roughness={0.55} />
      </mesh>
      <mesh position={[4.1, 3.02, -2.5]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[4.1, 0.85, 0.1]} />
        <meshStandardMaterial map={loomsSign} roughness={0.62} />
      </mesh>

      {/* Upper Floor Balconies with MS horizontal grille railings */}
      {[3.5, 6.9].map((fy) => (
        <group key={fy} position={[4.45, fy, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.14, 9.6]} />
            <meshStandardMaterial color="#B5A996" roughness={0.88} />
          </mesh>
          {/* Powder-coated dark MS railings */}
          {[0.32, 0.62, 0.92].map((ry) => (
            <mesh key={ry} position={[0.42, ry, 0]}>
              <boxGeometry args={[0.035, 0.035, 9.5]} />
              <meshStandardMaterial color="#2B2E30" metalness={0.65} roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Upper Floor Windows */}
      {[-3.0, 0, 3.0].map((wz, i) => (
        <React.Fragment key={wz}>
          <SuratWindow position={[4.0, 5.05, wz]} rotationY={Math.PI / 2} width={1.32} height={1.55} variant={i + 2} />
          <SuratWindow position={[4.0, 8.45, wz]} rotationY={Math.PI / 2} width={1.32} height={1.55} variant={i} />
        </React.Fragment>
      ))}

      {/* Wall-mounted AC Outdoor Unit & Vertical Drain Pipe */}
      <group position={[4.28, 4.35, -4.6]}>
        <RoundedBox args={[0.38, 0.56, 0.82]} radius={0.02} castShadow>
          <meshStandardMaterial color="#CFCBC2" roughness={0.65} />
        </RoundedBox>
        <mesh position={[0.195, 0, -0.14]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.2, 16]} />
          <meshStandardMaterial color="#2E3032" roughness={0.7} />
        </mesh>
      </group>
      <mesh position={[4.08, 5.0, -5.1]}>
        <cylinderGeometry args={[0.045, 0.045, 10.0, 8]} />
        <meshStandardMaterial color="#6C7074" roughness={0.75} />
      </mesh>

      {/* Outdoor Teak Café Table, Stools, Stainless Kettle & Cutting Chai Glasses */}
      <group position={[5.35, 0, 2.3]}>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 0.72, 10]} />
          <meshStandardMaterial color="#26282A" metalness={0.75} roughness={0.48} />
        </mesh>
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.28, 0.04, 16]} />
          <meshStandardMaterial color="#26282A" metalness={0.75} roughness={0.48} />
        </mesh>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.04, 24]} />
          <meshStandardMaterial map={teak.map} roughness={0.64} />
        </mesh>
        {/* Steel kettle */}
        <mesh position={[-0.1, 0.84, 0.05]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 0.16, 14]} />
          <meshStandardMaterial color="#B5BABE" metalness={0.9} roughness={0.28} />
        </mesh>
        {/* 2 tiny cutting chai glasses */}
        {[[0.12, -0.06], [0.06, 0.14]].map(([gx, gz], idx) => (
          <mesh key={idx} position={[gx, 0.8, gz]}>
            <cylinderGeometry args={[0.028, 0.022, 0.075, 12]} />
            <meshPhysicalMaterial color="#C89E72" roughness={0.22} clearcoat={0.8} transparent opacity={0.85} />
          </mesh>
        ))}
        {/* Teak Stool */}
        <group position={[0.68, 0, -0.3]}>
          <mesh position={[0, 0.46, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.17, 0.045, 16]} />
            <meshStandardMaterial map={teak.map} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.14, 0.44, 10]} />
            <meshStandardMaterial color="#2A2B2D" metalness={0.65} roughness={0.5} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

/**
 * Reusable Asymmetric Surati Residential / Commercial Mid-Rise Block
 * Used for midground variety & opposite street frontage (never identical clones).
 */
const SuratiBuildingBlock: React.FC<{
  name: string;
  position: [number, number, number];
  facing: 'east' | 'west';
  widthZ: number;
  depthX?: number;
  floors: number;
  preset: 'plaster-sage' | 'plaster-sandstone' | 'plaster-cream' | 'plaster-ochre' | 'raw-concrete';
  hasBrickAccent?: boolean;
  seedOffset?: number;
}> = ({
  name,
  position,
  facing,
  widthZ,
  depthX = 8.4,
  floors,
  preset,
  hasBrickAccent = false,
  seedOffset = 0,
}) => {
  const matTex = useMemo(() => getSuratPBR(preset, 2, Math.max(1, Math.round(floors / 2)), 256), [preset, floors]);
  const brickTex = useMemo(() => getSuratPBR('brick-weathered', 2, 2, 256), []);
  const floorH = 3.25;
  const totalH = floors * floorH;
  const signDir = facing === 'east' ? 1 : -1;
  const rotY = facing === 'east' ? Math.PI / 2 : -Math.PI / 2;
  const faceX = signDir * (depthX / 2);
  const cols = Math.max(2, Math.floor(widthZ / 3.2));

  return (
    <group name={name} position={position}>
      {/* Main solid building volume */}
      <mesh position={[0, totalH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[depthX, totalH, widthZ]} />
        <meshStandardMaterial
          map={matTex.map}
          normalMap={matTex.normalMap}
          roughnessMap={matTex.roughnessMap}
          roughness={0.9}
        />
      </mesh>
      {/* Optional weathered brick feature bay */}
      {hasBrickAccent && (
        <mesh position={[faceX + signDir * 0.04, totalH * 0.52, widthZ * 0.24]} castShadow receiveShadow>
          <boxGeometry args={[0.14, totalH * 0.72, widthZ * 0.34]} />
          <meshStandardMaterial map={brickTex.map} normalMap={brickTex.normalMap} roughnessMap={brickTex.roughnessMap} roughness={0.92} />
        </mesh>
      )}
      {/* Parapet coping cap */}
      <mesh position={[0, totalH + 0.45, 0]} castShadow>
        <boxGeometry args={[depthX + 0.16, 0.9, widthZ + 0.16]} />
        <meshStandardMaterial color="#B5ABA0" roughness={0.9} />
      </mesh>
      {/* Rooftop overhead water tank (iconic Indian skyline signature) */}
      <mesh position={[-signDir * 1.4, totalH + 1.35, -widthZ * 0.2]} castShadow>
        <cylinderGeometry args={[0.58, 0.58, 1.15, 16]} />
        <meshStandardMaterial color="#2D3033" roughness={0.7} />
      </mesh>
      {/* Lift/stair bulkhead */}
      <mesh position={[signDir * 0.6, totalH + 1.75, widthZ * 0.2]} castShadow>
        <boxGeometry args={[2.8, 1.9, 3.0]} />
        <meshStandardMaterial color="#9E978B" roughness={0.9} />
      </mesh>

      {/* Floors: floor slab ledges + MS grilles + recessed windows */}
      {Array.from({ length: floors }, (_, fl) => {
        const fy = fl * floorH;
        return (
          <React.Fragment key={fl}>
            {fl > 0 && (
              <group position={[faceX + signDir * 0.42, fy, 0]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[0.92, 0.16, widthZ - 0.8]} />
                  <meshStandardMaterial color="#BDB3A4" roughness={0.88} />
                </mesh>
                {/* Thin MS balcony railing */}
                <mesh position={[signDir * 0.42, 0.92, 0]}>
                  <boxGeometry args={[0.04, 0.04, widthZ - 0.85]} />
                  <meshStandardMaterial color="#2B2D2F" metalness={0.62} roughness={0.52} />
                </mesh>
                <mesh position={[signDir * 0.42, 0.5, 0]}>
                  <boxGeometry args={[0.025, 0.03, widthZ - 0.85]} />
                  <meshStandardMaterial color="#2B2D2F" metalness={0.62} roughness={0.52} />
                </mesh>
              </group>
            )}
            {Array.from({ length: cols }, (_, ci) => {
              const wz = ((ci + 0.5) / cols - 0.5) * (widthZ - 1.4);
              return (
                <SuratWindow
                  key={`${fl}-${ci}`}
                  position={[faceX + signDir * 0.01, fy + 1.65, wz]}
                  rotationY={rotY}
                  width={1.4}
                  height={fl === 0 ? 2.15 : 1.55}
                  variant={fl + ci + seedOffset}
                  hasHood={fl > 0}
                />
              );
            })}
          </React.Fragment>
        );
      })}
    </group>
  );
};

/**
 * Organic Branching Indian Neem / Rain Tree
 * Tapered curved bark trunk splitting into branching limbs with layered
 * muted-olive irregular foliage clusters (zero bright lollipop spheres!).
 */
const NeemTree: React.FC<{
  position: [number, number, number];
  scale?: number;
  rotationY?: number;
}> = ({ position, scale = 1, rotationY = 0 }) => {
  const bark = useMemo(() => getSuratPBR('tree-bark', 1, 3, 128), []);
  const leafA = useMemo(() => createNeemFoliageTexture(0), []);
  const leafB = useMemo(() => createNeemFoliageTexture(1), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  // Deterministic overlapping botanical leaf-card cluster anchored around branching crown
  const cards = useMemo(() => {
    const out: Array<{ pos: [number, number, number]; rot: [number, number, number]; sz: number; v: number }> = [];
    const centers: Array<[number, number, number, number]> = [
      [0, 5.2, 0, 2.25],
      [-1.25, 4.75, 0.45, 1.95],
      [1.2, 4.85, -0.35, 2.0],
      [0.35, 5.85, 0.55, 1.85],
      [-0.55, 5.6, -0.7, 1.9],
      [0.85, 4.45, 0.85, 1.7],
      [-0.95, 4.4, -0.75, 1.7],
      [0, 6.2, -0.15, 1.65],
    ];
    centers.forEach(([cx, cy, cz, sz], ci) => {
      // 4 intersecting angled planes per cluster center so silhouette looks rich from every camera angle
      for (let k = 0; k < 4; k++) {
        const yaw = (k / 4) * Math.PI + ci * 0.55;
        const pitch = ((k % 2 === 0 ? 1 : -1) * 0.35) + ((ci % 3) - 1) * 0.16;
        const ox = Math.sin(yaw * 2 + ci) * 0.28;
        const oy = Math.cos(k + ci) * 0.22;
        const oz = Math.cos(yaw * 2 + ci) * 0.28;
        out.push({ pos: [cx + ox, cy + oy, cz + oz], rot: [pitch, yaw, (ci + k) * 0.4], sz, v: (ci + k) % 2 });
      }
    });
    return out;
  }, []);

  return (
    <group name="NeemTree" position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Square concrete tree-pit curb seated on footpath */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[1.15, 0.08, 1.15]} />
        <meshStandardMaterial color="#8F887D" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshStandardMaterial color="#4D4235" roughness={0.98} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.2, 3.2]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.44} depthWrite={false} />
      </mesh>
      {/* Main slightly leaning tapered trunk */}
      <mesh position={[0, 1.85, 0]} rotation={[0.04, 0, -0.05]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.27, 3.7, 12]} />
        <meshStandardMaterial map={bark.map} normalMap={bark.normalMap} roughnessMap={bark.roughnessMap} roughness={0.94} />
      </mesh>
      {/* Secondary spreading limbs */}
      {[
        [0.52, 3.75, 0.15, 0.28, -0.5, 1.75],
        [-0.55, 3.65, -0.1, -0.22, 0.52, 1.65],
        [0.05, 3.8, -0.45, -0.5, -0.1, 1.6],
        [-0.15, 3.7, 0.42, 0.48, 0.22, 1.5],
      ].map(([bx, by, bz, rx, rz, len], i) => (
        <mesh key={i} position={[bx, by, bz]} rotation={[rx, 0, rz]} castShadow>
          <cylinderGeometry args={[0.055, 0.105, len, 10]} />
          <meshStandardMaterial map={bark.map} roughness={0.94} />
        </mesh>
      ))}
      {/* Lacy multi-card alpha-cutout Neem foliage canopy */}
      {cards.map((c, i) => (
        <mesh key={i} position={c.pos} rotation={c.rot} castShadow receiveShadow>
          <planeGeometry args={[c.sz, c.sz]} />
          <meshStandardMaterial
            map={c.v === 0 ? leafA : leafB}
            alphaTest={0.45}
            side={THREE.DoubleSide}
            roughness={0.92}
            metalness={0.02}
          />
        </mesh>
      ))}
    </group>
  );
};

/** Galvanized Steel Indian Boulevard Streetlight Pole */
const StreetLampPole: React.FC<{ position: [number, number, number]; armDir: 1 | -1 }> = ({ position, armDir }) => (
  <group position={position}>
    <mesh position={[0, 3.6, 0]} castShadow>
      <cylinderGeometry args={[0.055, 0.095, 7.2, 12]} />
      <meshStandardMaterial color="#4A4E52" metalness={0.72} roughness={0.48} />
    </mesh>
    <mesh position={[armDir * 0.72, 7.05, 0]} rotation={[0, 0, armDir * -1.28]} castShadow>
      <cylinderGeometry args={[0.032, 0.042, 1.55, 8]} />
      <meshStandardMaterial color="#4A4E52" metalness={0.72} roughness={0.48} />
    </mesh>
    <mesh position={[armDir * 1.48, 7.28, 0]} castShadow>
      <boxGeometry args={[0.42, 0.09, 0.22]} />
      <meshStandardMaterial color="#383B3E" metalness={0.75} roughness={0.42} />
    </mesh>
  </group>
);

/** Subtle Catenary Overhead Utility Wire spanning cleanly between poles */
const OverheadWire: React.FC<{ from: [number, number, number]; to: [number, number, number]; sag?: number }> = ({
  from,
  to,
  sag = 0.55,
}) => {
  const geo = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    return new THREE.TubeGeometry(curve, 18, 0.012, 6, false);
  }, [from, to, sag]);

  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#202122" roughness={0.85} />
    </mesh>
  );
};

/** Authentic Green IRC Directional Road Sign */
const SuratRoadSign: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const signTex = useMemo(() => createRoadSignTexture(), []);
  return (
    <group name="RoadSign_GhodDod" position={position}>
      {[-0.65, 0.65].map((px) => (
        <mesh key={px} position={[px, 1.8, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.048, 3.6, 10]} />
          <meshStandardMaterial color="#55595E" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 3.25, 0.06]} castShadow>
        <boxGeometry args={[1.95, 1.14, 0.05]} />
        <meshStandardMaterial color="#244032" metalness={0.45} roughness={0.62} />
      </mesh>
      <mesh position={[0, 3.25, 0.088]}>
        <planeGeometry args={[1.9, 1.1]} />
        <meshStandardMaterial map={signTex} roughness={0.52} />
      </mesh>
    </group>
  );
};

/** Distant Surat Skyline Towers with authentic window grids softening into atmospheric haze */
const DistantSuratSkyline: React.FC = () => {
  const texWarm = useMemo(() => createSkylineFacadeTexture('#B5AA99', 8, 4), []);
  const texCool = useMemo(() => createSkylineFacadeTexture('#A6A39B', 10, 5), []);
  const texOchre = useMemo(() => createSkylineFacadeTexture('#B9A68F', 7, 4), []);

  // Positioned naturally on both flanks leaving a warm open sky corridor straight down -Z
  const towers: Array<[number, number, number, number, number, THREE.CanvasTexture]> = [
    [-16, -72, 13, 25, 12, texWarm],
    [-31, -82, 15, 31, 13, texCool],
    [16, -74, 12, 26, 12, texOchre],
    [32, -84, 16, 22, 13, texWarm],
    [-13, -96, 14, 28, 12, texCool],
    [14, -98, 15, 24, 12, texWarm],
    [-25, -108, 17, 34, 14, texOchre],
    [26, -110, 18, 29, 14, texCool],
    [-2, -122, 16, 19, 14, texCool],
  ];

  return (
    <group name="DistantSuratSkyline">
      {towers.map(([x, z, w, h, d, tex], idx) => (
        <group key={idx} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial map={tex} roughness={0.94} />
          </mesh>
          {/* Rooftop stairwell core silhouette */}
          <mesh position={[0, h + 1.1, 0]}>
            <boxGeometry args={[w * 0.34, 2.2, d * 0.34]} />
            <meshStandardMaterial color="#9E988E" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * Complete Authentic Real-World Surat Street Film Environment
 * Cinematic natural late-afternoon lighting, zero neon/sci-fi, real-world scale.
 */
export const SuratEnvironment: React.FC<{ time: number }> = ({ time }) => {
  const asphalt = useMemo(() => getSuratPBR('asphalt', 2, 22, 256), []);
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 2, 34, 256), []);

  return (
    <group name="SuratFilmSet">
      <color attach="background" args={['#DDD0BA']} />
      {/* Restrained natural late-afternoon atmospheric perspective haze */}
      <fog attach="fog" args={['#DDD0BA', 30, 140]} />

      <NaturalDaylightIBL />
      <NaturalSkyDome />

      {/* Oppenheimer-inspired Natural Late-Afternoon Sunlight + Soft Bounce */}
      <hemisphereLight args={['#C6D5E4', '#8C7C68', 0.92]} />
      <directionalLight
        position={[24, 15, 10]}
        intensity={3.05}
        color="#FFF0D4"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-camera-far={72}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={20}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
      />
      {/* Gentle cool-warm indirect facade bounce so shadows retain cinematic detail */}
      <directionalLight position={[-18, 9, -8]} intensity={0.55} color="#D2DCE6" />

      {/* Weathered Asphalt Two-Lane Road (width 9.2m) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -50]} receiveShadow>
        <planeGeometry args={[9.4, 145]} />
        <meshStandardMaterial
          map={asphalt.map}
          normalMap={asphalt.normalMap}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={asphalt.roughnessMap}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>
      {/* Ground skirt outside buildings so horizon never leaks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -55]}>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#8F877B" roughness={0.96} />
      </mesh>

      {/* Faded White Thermoplastic Center Dashed Line & Zebra Crossing */}
      {Array.from({ length: 18 }, (_, idx) => {
        const z = -9 - idx * 5.2;
        return (
          <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, z]}>
            <planeGeometry args={[0.14, 2.5]} />
            <meshStandardMaterial color="#C8C3B8" roughness={0.9} transparent opacity={0.78} />
          </mesh>
        );
      })}
      {/* Subtle worn foreground zebra crossing */}
      {[-3.4, -2.55, -1.7, -0.85, 0, 0.85, 1.7, 2.55, 3.4].map((zx) => (
        <mesh key={zx} rotation={[-Math.PI / 2, 0, 0]} position={[zx, 0.007, 1.2]}>
          <planeGeometry args={[0.45, 2.2]} />
          <meshStandardMaterial color="#C9C4B8" roughness={0.92} transparent opacity={0.62} />
        </mesh>
      ))}
      {/* Clean raised concrete road divider median strip past intersection */}
      <mesh position={[0, 0.08, -42]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.16, 62]} />
        <meshStandardMaterial color="#9E968B" roughness={0.92} />
      </mesh>

      {/* Interlocking Paver-Block Footpaths (West & East, top surface at y = 0.16) */}
      {[-6.6, 6.6].map((fx) => (
        <group key={fx}>
          <mesh position={[fx, 0.08, -50]} receiveShadow>
            <boxGeometry args={[4.0, 0.16, 145]} />
            <meshStandardMaterial
              map={pavers.map}
              normalMap={pavers.normalMap}
              roughnessMap={pavers.roughnessMap}
              roughness={0.88}
            />
          </mesh>
          {/* Weathered Concrete Curb Edge */}
          <mesh position={[fx > 0 ? 4.55 : -4.55, 0.09, -50]} receiveShadow castShadow>
            <boxGeometry args={[0.2, 0.18, 145]} />
            <meshStandardMaterial color="#A0998E" roughness={0.92} />
          </mesh>
        </group>
      ))}
      {/* Cast-iron gutter drain grates along west curb */}
      {[-1.5, -14.5, -28.0].map((gz) => (
        <mesh key={gz} rotation={[-Math.PI / 2, 0, 0]} position={[-4.25, 0.006, gz]}>
          <planeGeometry args={[0.42, 0.72]} />
          <meshStandardMaterial color="#323335" metalness={0.65} roughness={0.68} />
        </mesh>
      ))}

      {/* Clean Matte Municipal Steel Dustbin */}
      <group position={[-5.1, 0.16, -6.1]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.16, 0.84, 16]} />
          <meshStandardMaterial color="#3C4E42" roughness={0.58} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.86, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.06, 16]} />
          <meshStandardMaterial color="#2C2E30" roughness={0.55} metalness={0.6} />
        </mesh>
      </group>

      {/* Authentic Asymmetric Surat Architecture — West (Sunlit) Side */}
      <KshetrapalHeritageHouse />
      <TapiChaiArcade />
      <SuratiBuildingBlock
        name="Building_WestModern_G4"
        position={[-12.8, 0.16, -22.5]}
        facing="east"
        widthZ={12.8}
        floors={5}
        preset="plaster-sage"
        seedOffset={1}
      />
      <SuratiBuildingBlock
        name="Building_WestMid_G4"
        position={[-12.8, 0.16, -37.2]}
        facing="east"
        widthZ={14.0}
        floors={4}
        preset="plaster-sandstone"
        hasBrickAccent
        seedOffset={3}
      />
      <SuratiBuildingBlock
        name="Building_WestFar_G5"
        position={[-13.0, 0.16, -51.5]}
        facing="east"
        widthZ={13.0}
        floors={5}
        preset="raw-concrete"
        seedOffset={2}
      />

      {/* Authentic Asymmetric Surat Architecture — East (Soft Shade) Side */}
      <SuratiBuildingBlock
        name="Building_EastBoutique_G3"
        position={[12.8, 0.16, 1.5]}
        facing="west"
        widthZ={13.2}
        floors={4}
        preset="raw-concrete"
        hasBrickAccent
        seedOffset={4}
      />
      <SuratiBuildingBlock
        name="Building_EastResidence_G3"
        position={[12.8, 0.16, -12.8]}
        facing="west"
        widthZ={12.4}
        floors={3}
        preset="plaster-sandstone"
        seedOffset={2}
      />
      <SuratiBuildingBlock
        name="Building_EastMid_G4"
        position={[12.8, 0.16, -28.0]}
        facing="west"
        widthZ={15.0}
        floors={5}
        preset="plaster-cream"
        seedOffset={5}
      />
      <SuratiBuildingBlock
        name="Building_EastFar_G4"
        position={[13.0, 0.16, -45.5]}
        facing="west"
        widthZ={16.0}
        floors={4}
        preset="plaster-ochre"
        seedOffset={1}
      />

      {/* Organic Neem Trees framing the boulevard with natural dappled shade */}
      <NeemTree position={[-5.35, 0.16, 3.2]} scale={1.08} rotationY={0.4} />
      <NeemTree position={[-5.35, 0.16, -16.8]} scale={1.18} rotationY={2.1} />
      <NeemTree position={[5.35, 0.16, -2.2]} scale={1.12} rotationY={1.3} />
      <NeemTree position={[5.35, 0.16, -21.5]} scale={1.02} rotationY={3.8} />
      <NeemTree position={[-5.35, 0.16, -34.0]} scale={1.06} rotationY={0.9} />
      <NeemTree position={[5.35, 0.16, -38.5]} scale={1.1} rotationY={2.7} />

      {/* Boulevard Streetlights & Restrained Catenary Overhead Utility Wires */}
      <StreetLampPole position={[-4.95, 0.16, -4.2]} armDir={1} />
      <StreetLampPole position={[-4.95, 0.16, -23.5]} armDir={1} />
      <StreetLampPole position={[4.95, 0.16, -11.5]} armDir={-1} />
      <StreetLampPole position={[4.95, 0.16, -31.5]} armDir={-1} />
      <OverheadWire from={[-4.95, 6.45, -4.2]} to={[-4.95, 6.45, -23.5]} sag={0.62} />
      <OverheadWire from={[-4.95, 6.22, -4.2]} to={[-4.95, 6.22, -23.5]} sag={0.74} />
      <OverheadWire from={[4.95, 6.35, -11.5]} to={[4.95, 6.35, -31.5]} sag={0.65} />

      {/* Authentic Green/White IRC Surat Directional Road Sign (clear of tree canopy) */}
      <SuratRoadSign position={[5.1, 0.16, -7.2]} />

      {/* Realistic Grounded Vehicles (Road Level y = 0) */}
      <AutoRickshawGJ05 position={[-2.75, 0, -4.2]} rotationY={0.14} plateNumber="AX 4821" />
      <CommuterScooter position={[-3.38, 0, -9.0]} rotationY={0.28} bodyColor="#5F666C" />
      <CommuterScooter position={[3.35, 0, -10.8]} rotationY={-2.88} bodyColor="#75413B" />
      <ParkedSedan position={[2.85, 0, -18.5]} rotationY={Math.PI} bodyColor="#9DA1A4" />
      <AutoRickshawGJ05 position={[2.65, 0, -32.0]} rotationY={Math.PI - 0.08} plateNumber="BT 2093" />

      {/* High-Quality Articulated 3D Stick-Man NPCs (Footpath Level y = 0.16) */}
      {/* 1. Sipping cutting chai at Tapi Chai House */}
      <StickmanNPC
        name="NPC_ChaiCustomer1"
        position={[-6.45, 0.16, -7.25]}
        rotationY={2.5}
        pose="chai-sip"
        time={time}
        phase={0.3}
        heightScale={0.98}
        shirtColor="#596452"
        pantsColor="#3A3C3F"
        isKurta
      />
      {/* 2. Talking warmly outside Tapi Chai House */}
      <StickmanNPC
        name="NPC_ChaiCustomer2"
        position={[-6.2, 0.16, -8.35]}
        rotationY={-0.35}
        pose="conversation"
        time={time}
        phase={1.4}
        heightScale={1.03}
        shirtColor="#DFD8CB"
        pantsColor="#3B4554"
        stoleColor="#8B5A42"
      />
      {/* 3. Walking naturally down sunlit foreground footpath */}
      <StickmanNPC
        name="NPC_WalkerWest"
        position={[-6.45, 0.16, 0.2 - time * 0.62]}
        rotationY={Math.PI}
        pose="walk"
        time={time}
        phase={0.8}
        heightScale={1.0}
        shirtColor="#566370"
        pantsColor="#2E3033"
        hasBag
      />
      {/* 4. Waiting relaxed near the GJ-05 Auto-Rickshaw */}
      <StickmanNPC
        name="NPC_AutoPassenger"
        position={[-5.35, 0.16, -3.55]}
        rotationY={1.35}
        pose="stand-relaxed"
        time={time}
        phase={2.2}
        heightScale={0.94}
        shirtColor="#9A6048"
        pantsColor="#D6CFC2"
        stoleColor="#4E584B"
        isKurta
      />
      {/* 5. Walking along shaded East footpath (midground depth) */}
      <StickmanNPC
        name="NPC_WalkerEast"
        position={[6.25, 0.16, -14.5 + time * 0.55]}
        rotationY={0}
        pose="walk"
        time={time}
        phase={3.1}
        heightScale={1.02}
        shirtColor="#C8C2B4"
        pantsColor="#383A3D"
      />

      {/* Distant Surat Apartment Skyline */}
      <DistantSuratSkyline />
    </group>
  );
};
