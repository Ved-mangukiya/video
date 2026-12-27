import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Environment, Lightformer, RoundedBox } from '@react-three/drei';
import { getBokehTexture, getPBRTextures, getRadialGlowTexture } from '../three/proceduralPBR';

/**
 * Deterministic Camera Rig for Remotion + @remotion/three.
 * Forces exact camera position & forward lookAt on every frame so ThreeCanvas
 * never snaps/flips backward toward world origin (0, 0, 0) when camZ <= 0.
 */
export const CameraRig: React.FC<{
  position: [number, number, number];
  lookAt: [number, number, number];
}> = ({ position, lookAt }) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  camera.updateMatrixWorld();
  return null;
};

interface SceneEnvironment3DProps {
  time: number;
  camZ: number;
  corridorLength?: number;
  accentGold?: string;
  accentCyan?: string;
  bgColor?: string;
}

/**
 * Procedural Studio/Cathedral Image-Based Lighting (IBL)
 * Runs 100% offline via WebGLCubeRenderTarget with zero external HDR fetches.
 * Gives brushed gold, titanium, honed marble, and glass authentic specular reflections.
 */
export const ProceduralIBL: React.FC = () => (
  <Environment resolution={256} frames={1} environmentIntensity={0.95}>
    {/* Overhead cool-white cathedral skylight strip */}
    <Lightformer
      form="rect"
      intensity={2.8}
      position={[0, 12, -8]}
      rotation={[Math.PI / 2, 0, 0]}
      scale={[6, 40, 1]}
      color="#E6F0FF"
    />
    {/* Warm golden key softbox (camera-right) */}
    <Lightformer
      form="rect"
      intensity={3.6}
      position={[11, 5, 4]}
      rotation={[0, -Math.PI / 2.2, 0]}
      scale={[14, 7, 1]}
      color="#FFE0A3"
    />
    {/* Cool sapphire fill panel (camera-left) */}
    <Lightformer
      form="rect"
      intensity={2.2}
      position={[-11, 4, -6]}
      rotation={[0, Math.PI / 2.2, 0]}
      scale={[16, 6, 1]}
      color="#63B3FF"
    />
    {/* Distant golden horizon bounce band */}
    <Lightformer
      form="ring"
      intensity={2.6}
      position={[0, 2.5, -24]}
      scale={12}
      color="#F5C76B"
    />
    {/* Subtle warm ground bounce so downward-facing metal bevels never crush to black */}
    <Lightformer
      form="rect"
      intensity={0.75}
      position={[0, -8, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[40, 40, 1]}
      color="#2A2018"
    />
  </Environment>
);

/**
 * Atmospheric Horizon Sky Dome (GLSL)
 * Smooth architectural twilight gradient with horizon light band and subtle mist strata.
 */
const AtmosphericSkyDome: React.FC<{ time: number; bgColor: string }> = ({ time, bgColor }) => {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#040812') },
      uMid: { value: new THREE.Color(bgColor) },
      uHorizon: { value: new THREE.Color('#1B2F4D') },
      uGlow: { value: new THREE.Color('#D9A441') },
    }),
    [bgColor]
  );
  uniforms.uTime.value = time;

  return (
    <mesh position={[0, 0, -14]} renderOrder={-10}>
      <sphereGeometry args={[72, 32, 24]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorldDir;
          void main() {
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec3 uZenith;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uGlow;
          varying vec3 vWorldDir;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          void main() {
            float h = clamp(vWorldDir.y, -0.25, 1.0);
            vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
            col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

            // Distant architectural skylight sun halo along -Z corridor axis
            vec3 sunDir = normalize(vec3(0.0, 0.14, -1.0));
            float sunDot = max(0.0, dot(normalize(vWorldDir), sunDir));
            col += uGlow * pow(sunDot, 10.0) * 0.42;
            col += vec3(1.0, 0.9, 0.72) * pow(sunDot, 96.0) * 0.55;

            // Soft layered mist band near horizon
            float mistN = noise(vec2(vWorldDir.x * 4.2 + uTime * 0.025, h * 10.0)) * 0.65
                        + noise(vec2(vWorldDir.x * 8.5 - uTime * 0.018, h * 18.0)) * 0.35;
            float horizonBand = exp(-pow((h - 0.04) * 5.2, 2.0));
            col += vec3(0.22, 0.34, 0.52) * mistN * horizonBand * 0.38;

            // Subtle warm horizon rim strip
            float rim = exp(-abs(h - 0.01) * 26.0);
            col += uGlow * rim * 0.14;

            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

/**
 * Photorealistic Reflective Water / Dark Mirror Basin Shader (GLSL)
 * Analytic multi-wave surface normals, Schlick Fresnel reflections, dual-tone
 * specular sun/corridor glints, submerged brass caustics grid, and distance fog.
 */
const ReflectingWaterBasin: React.FC<{
  time: number;
  bgColor: string;
  bayCount: number;
  baySpacing: number;
}> = ({ time, bgColor, bayCount, baySpacing }) => {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#040914') },
      uShallow: { value: new THREE.Color('#0C2142') },
      uSkyColor: { value: new THREE.Color('#3B6EA5') },
      uGold: { value: new THREE.Color('#E8B954') },
      uCyan: { value: new THREE.Color('#38BDF8') },
      uFogColor: { value: new THREE.Color('#1B2F4D') },
      uBaySpacing: { value: baySpacing },
      uBayCount: { value: bayCount },
    }),
    [bgColor, baySpacing, bayCount]
  );
  uniforms.uTime.value = time;

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, -16]} receiveShadow>
      <planeGeometry args={[96, 110, 80, 80]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`
          uniform float uTime;
          varying vec3 vWorldPos;
          varying vec2 vUv;
          varying float vWave;
          void main() {
            vUv = uv;
            vec3 pos = position;
            float w =
              sin(pos.x * 0.55 + uTime * 1.15) * 0.032 +
              cos(pos.y * 0.48 - uTime * 0.92) * 0.028 +
              sin((pos.x * 0.35 + pos.y * 0.35) + uTime * 1.45) * 0.018;
            pos.z += w;
            vWave = w;
            vec4 world = modelMatrix * vec4(pos, 1.0);
            vWorldPos = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec3 uDeep;
          uniform vec3 uShallow;
          uniform vec3 uSkyColor;
          uniform vec3 uGold;
          uniform vec3 uCyan;
          uniform vec3 uFogColor;
          uniform float uBaySpacing;

          varying vec3 vWorldPos;
          varying vec2 vUv;
          varying float vWave;

          // Analytic surface normal for crisp micro-ripple specular highlights
          vec3 waterNormal(vec2 p, float t) {
            float dx =
              0.042 * cos(p.x * 1.7 + t * 1.3) +
              0.024 * cos(p.x * 3.1 - p.y * 1.9 + t * 1.8) +
              0.014 * cos(p.x * 6.7 + p.y * 5.3 - t * 2.1);
            float dz =
              -0.038 * sin(p.y * 1.4 - t * 1.1) +
              0.022 * sin(p.x * 2.2 + p.y * 2.9 + t * 1.6) +
              0.012 * cos(p.x * 5.1 - p.y * 6.2 + t * 2.4);
            // Concentric gentle ripples along walkway flanks
            float rLeft = length(p - vec2(-3.8, -8.0));
            float rRight = length(p - vec2(3.8, -15.0));
            float ripL = cos(rLeft * 5.0 - t * 2.4) * exp(-rLeft * 0.25) * 0.032;
            float ripR = cos(rRight * 5.0 - t * 2.1) * exp(-rRight * 0.25) * 0.032;
            return normalize(vec3(-(dx + ripL), 1.0, -(dz + ripR)));
          }

          void main() {
            vec2 wp = vWorldPos.xz;
            vec3 N = waterNormal(wp, uTime);
            vec3 V = normalize(cameraPosition - vWorldPos);

            // Schlick Fresnel approximation for realistic water reflectance
            float ndotv = clamp(dot(N, V), 0.0, 1.0);
            float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

            // Subtle submerged architectural stone grid
            vec2 tile = abs(fract(wp * 0.45) - 0.5);
            float seam = smoothstep(0.475, 0.495, max(tile.x, tile.y));
            float caustic = pow(max(0.0, sin(wp.x * 2.3 + uTime * 0.9) * cos(wp.y * 2.0 - uTime * 0.7)), 3.0);

            vec3 base = mix(uDeep, uShallow, clamp(1.0 - abs(wp.x) / 14.0, 0.0, 1.0));
            base += vec3(0.08, 0.16, 0.28) * caustic * 0.28;
            base += uGold * seam * 0.07 * clamp(1.0 - abs(wp.x) / 12.0, 0.0, 1.0);

            // Sky & corridor ambient reflection
            vec3 R = reflect(-V, N);
            float skyMix = smoothstep(-0.05, 0.55, R.y);
            vec3 envRefl = mix(uGold * 0.18, uSkyColor * 0.55, skyMix);

            // Distant golden sun glint stretched across micro-ripples
            vec3 Lsun = normalize(vec3(0.0, 0.22, -1.0));
            vec3 Hsun = normalize(Lsun + V);
            float sunSpec = pow(max(0.0, dot(N, Hsun)), 140.0) * 1.45;
            float sunPath = pow(max(0.0, dot(N, Hsun)), 18.0) * 0.22;

            // Repeating warm gold reflection pools under colonnade bollards
            float bayPhase = mod(wp.y - 2.0, uBaySpacing) - uBaySpacing * 0.5;
            float bayGlow = exp(-bayPhase * bayPhase * 0.55);
            float curbDist = min(abs(abs(wp.x) - 2.8), abs(abs(wp.x) - 4.7));
            float lampPool = exp(-curbDist * curbDist * 0.9) * bayGlow;

            // Soft cyan center reflections matching overhead skylights
            float centerStrip = exp(-wp.x * wp.x * 0.045) * 0.16;

            vec3 col = mix(base, envRefl, fresnel * 0.82);
            col += uGold * (sunSpec + sunPath + lampPool * 0.52);
            col += uCyan * (centerStrip * fresnel + max(0.0, vWave) * 1.2);

            // Smooth exponential horizon fog fade matching sky dome
            float dist = length(cameraPosition - vWorldPos);
            float fog = 1.0 - exp(-pow(max(0.0, dist - 8.0) * 0.036, 1.65));
            col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

/**
 * Elevated Central Obsidian-Marble & Brushed-Brass Causeway
 * Grounds the entire 3D corridor so hero cards and props sit inside real architecture.
 */
const CentralCauseway: React.FC<{ length: number; startZ: number; accentGold: string }> = ({
  length,
  startZ,
  accentGold,
}) => {
  const marbleTex = useMemo(() => getPBRTextures('dark-marble', 1, Math.round(length / 4), 256), [length]);
  const stoneTex = useMemo(() => getPBRTextures('travertine-stone', 1, Math.round(length / 3), 256), [length]);
  const goldTex = useMemo(() => getPBRTextures('brushed-gold', 1, 8, 256), []);
  const centerZ = startZ - length / 2;

  return (
    <group>
      {/* Main polished dark-marble walkway deck */}
      <mesh position={[0, -2.06, centerZ]} receiveShadow castShadow>
        <boxGeometry args={[4.4, 0.28, length]} />
        <meshPhysicalMaterial
          map={marbleTex.map}
          normalMap={marbleTex.normalMap}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          roughnessMap={marbleTex.roughnessMap}
          roughness={0.35}
          metalness={0.14}
          clearcoat={0.75}
          clearcoatRoughness={0.18}
        />
      </mesh>

      {/* Recessed center inlay brass spine strip (proud of deck top -1.92 to prevent z-fighting) */}
      <mesh position={[0, -1.912, centerZ]} receiveShadow>
        <boxGeometry args={[0.14, 0.018, length]} />
        <meshStandardMaterial
          map={goldTex.map}
          normalMap={goldTex.normalMap}
          roughnessMap={goldTex.roughnessMap}
          metalness={0.94}
          roughness={0.22}
        />
      </mesh>

      {/* Flanking travertine stone curbs + glowing linear LED wash strips */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Raised beveled stone curb */}
          <mesh position={[side * 2.34, -1.96, centerZ]} receiveShadow castShadow>
            <boxGeometry args={[0.38, 0.48, length]} />
            <meshStandardMaterial
              map={stoneTex.map}
              normalMap={stoneTex.normalMap}
              normalScale={new THREE.Vector2(0.75, 0.75)}
              roughnessMap={stoneTex.roughnessMap}
              roughness={0.85}
              metalness={0.05}
            />
          </mesh>
          {/* Inner brass coping trim along top edge of curb */}
          <mesh position={[side * 2.18, -1.71, centerZ]}>
            <boxGeometry args={[0.07, 0.04, length]} />
            <meshStandardMaterial
              map={goldTex.map}
              normalMap={goldTex.normalMap}
              roughnessMap={goldTex.roughnessMap}
              metalness={0.95}
              roughness={0.2}
            />
          </mesh>
          {/* Outer recessed warm-gold linear LED edge strip illuminating the water */}
          <mesh position={[side * 2.535, -1.86, centerZ]}>
            <boxGeometry args={[0.03, 0.06, length]} />
            <meshStandardMaterial
              color={accentGold}
              emissive={accentGold}
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Repeating transverse brass expansion joints embedded across the marble slabs */}
      {Array.from({ length: Math.floor(length / 3.6) }, (_, idx) => {
        const z = startZ - idx * 3.6 - 1.8;
        return (
          <mesh key={idx} position={[0, -1.91, z]}>
            <boxGeometry args={[4.25, 0.014, 0.045]} />
            <meshStandardMaterial
              color="#D4AF37"
              metalness={0.92}
              roughness={0.22}
            />
          </mesh>
        );
      })}
    </group>
  );
};

/**
 * Monumental Classical-Modern Colonnade & Overhead Coffered Vault Arches
 * Uses GPU InstancedMesh across stepped plinths, brass collars, fluted shafts,
 * capitals, recessed light fins, and vaulted ceiling ribs.
 */
const GrandColonnade: React.FC<{
  bayCount: number;
  baySpacing: number;
  startZ: number;
  accentGold: string;
  accentCyan: string;
}> = ({ bayCount, baySpacing, startZ, accentGold, accentCyan }) => {
  const colCount = bayCount * 2;
  const colX = 5.15;
  const baseY = -2.2;
  const shaftHeight = 6.2;

  const stoneTex = useMemo(() => getPBRTextures('travertine-stone', 1, 2, 256), []);
  const slateTex = useMemo(() => getPBRTextures('obsidian-slate', 1, 3, 256), []);
  const goldTex = useMemo(() => getPBRTextures('brushed-gold', 1, 1, 256), []);
  const bronzeTex = useMemo(() => getPBRTextures('dark-bronze', 1, 2, 256), []);

  const populateColumns = (
    mesh: THREE.InstancedMesh | null,
    yOffset: number,
    scaleFn: (side: number, row: number) => [number, number, number],
    rotY = 0
  ) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < colCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const z = startZ - row * baySpacing;
      dummy.position.set(side * colX, baseY + yOffset, z);
      const [sx, sy, sz] = scaleFn(side, row);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(0, side * rotY, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const populateInnerLightFins = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < colCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const z = startZ - row * baySpacing;
      // Inner-facing recessed vertical strip facing toward walkway center
      dummy.position.set(side * (colX - 0.37), baseY + 1.15 + shaftHeight * 0.5, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const populateBollards = (
    mesh: THREE.InstancedMesh | null,
    xOffset: number,
    yOffset: number
  ) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < colCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const z = startZ - row * baySpacing;
      dummy.position.set(side * xOffset, yOffset, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const populateArches = (mesh: THREE.InstancedMesh | null, yPos: number) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let row = 0; row < bayCount; row++) {
      const z = startZ - row * baySpacing;
      dummy.position.set(0, yPos, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(row, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const archY = baseY + 1.15 + shaftHeight + 0.52;

  return (
    <group>
      {/* 1. Wide Stepped Stone Plinth Base */}
      <instancedMesh
        ref={(m) => populateColumns(m, 0.28, () => [1.62, 0.56, 1.62])}
        args={[undefined, undefined, colCount]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={stoneTex.map}
          normalMap={stoneTex.normalMap}
          roughnessMap={stoneTex.roughnessMap}
          roughness={0.82}
          metalness={0.05}
        />
      </instancedMesh>

      {/* 2. Upper Chamfered Obsidian Plinth Tier */}
      <instancedMesh
        ref={(m) => populateColumns(m, 0.78, () => [1.24, 0.44, 1.24])}
        args={[undefined, undefined, colCount]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={slateTex.map}
          normalMap={slateTex.normalMap}
          roughnessMap={slateTex.roughnessMap}
          roughness={0.48}
          metalness={0.32}
        />
      </instancedMesh>

      {/* 3. Brushed-Gold Base Collar Ring */}
      <instancedMesh
        ref={(m) => populateColumns(m, 1.07, () => [1, 1, 1])}
        args={[undefined, undefined, colCount]}
        castShadow
      >
        <cylinderGeometry args={[0.45, 0.52, 0.16, 20]} />
        <meshStandardMaterial
          map={goldTex.map}
          normalMap={goldTex.normalMap}
          roughnessMap={goldTex.roughnessMap}
          metalness={0.95}
          roughness={0.22}
        />
      </instancedMesh>

      {/* 4. Tapered 16-Flute Monumental Column Shaft */}
      <instancedMesh
        ref={(m) => populateColumns(m, 1.15 + shaftHeight / 2, () => [1, shaftHeight, 1])}
        args={[undefined, undefined, colCount]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.35, 0.42, 1, 16]} />
        <meshPhysicalMaterial
          map={slateTex.map}
          normalMap={slateTex.normalMap}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          roughnessMap={slateTex.roughnessMap}
          roughness={0.44}
          metalness={0.42}
          clearcoat={0.28}
          clearcoatRoughness={0.32}
        />
      </instancedMesh>

      {/* 5. Mid-Shaft & Neck Brushed-Brass Accent Rings */}
      <instancedMesh
        ref={(m) => populateColumns(m, 1.15 + shaftHeight * 0.48, () => [1, 1, 1])}
        args={[undefined, undefined, colCount]}
      >
        <cylinderGeometry args={[0.415, 0.415, 0.11, 20]} />
        <meshStandardMaterial
          map={goldTex.map}
          normalMap={goldTex.normalMap}
          metalness={0.95}
          roughness={0.2}
        />
      </instancedMesh>
      <instancedMesh
        ref={(m) => populateColumns(m, 1.15 + shaftHeight + 0.08, () => [1, 1, 1])}
        args={[undefined, undefined, colCount]}
      >
        <cylinderGeometry args={[0.47, 0.37, 0.18, 20]} />
        <meshStandardMaterial
          map={goldTex.map}
          normalMap={goldTex.normalMap}
          metalness={0.95}
          roughness={0.2}
        />
      </instancedMesh>

      {/* 6. Carved Stepped Capital Block */}
      <instancedMesh
        ref={(m) => populateColumns(m, 1.15 + shaftHeight + 0.36, () => [1.18, 0.38, 1.18])}
        args={[undefined, undefined, colCount]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={stoneTex.map}
          normalMap={stoneTex.normalMap}
          roughnessMap={stoneTex.roughnessMap}
          roughness={0.78}
          metalness={0.08}
        />
      </instancedMesh>

      {/* 7. Inner Vertical Architectural Sconce Light Fin */}
      <instancedMesh
        ref={populateInnerLightFins}
        args={[undefined, undefined, colCount]}
      >
        <boxGeometry args={[0.045, shaftHeight * 0.82, 0.075]} />
        <meshStandardMaterial
          color={accentCyan}
          emissive={accentCyan}
          emissiveIntensity={2.1}
          toneMapped={false}
        />
      </instancedMesh>

      {/* 8. Overhead Grand Vault Arch Structural Rib (Bronze / Slate) */}
      <instancedMesh
        ref={(m) => populateArches(m, archY)}
        args={[undefined, undefined, bayCount]}
        castShadow
      >
        <torusGeometry args={[colX, 0.24, 14, 48, Math.PI]} />
        <meshStandardMaterial
          map={bronzeTex.map}
          normalMap={bronzeTex.normalMap}
          roughnessMap={bronzeTex.roughnessMap}
          metalness={0.78}
          roughness={0.34}
        />
      </instancedMesh>

      {/* 9. Inner Coffered Brushed-Gold Arch Soffit Trim */}
      <instancedMesh
        ref={(m) => populateArches(m, archY)}
        args={[undefined, undefined, bayCount]}
      >
        <torusGeometry args={[colX - 0.22, 0.065, 10, 48, Math.PI]} />
        <meshStandardMaterial
          color={accentGold}
          emissive={accentGold}
          emissiveIntensity={1.35}
          metalness={0.92}
          roughness={0.22}
          toneMapped={false}
        />
      </instancedMesh>

      {/* 10. Grounded Walkway Bollard Lanterns along both curbs */}
      {/* Bollard Base Pedestal */}
      <instancedMesh
        ref={(m) => populateBollards(m, 2.34, -1.56)}
        args={[undefined, undefined, colCount]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.13, 0.16, 0.34, 8]} />
        <meshStandardMaterial
          map={bronzeTex.map}
          normalMap={bronzeTex.normalMap}
          metalness={0.82}
          roughness={0.34}
        />
      </instancedMesh>
      {/* Bollard Glowing Warm Glass Lantern Core */}
      <instancedMesh
        ref={(m) => populateBollards(m, 2.34, -1.24)}
        args={[undefined, undefined, colCount]}
      >
        <cylinderGeometry args={[0.095, 0.095, 0.3, 12]} />
        <meshStandardMaterial
          color="#FFE8B0"
          emissive="#F59E0B"
          emissiveIntensity={2.8}
          toneMapped={false}
        />
      </instancedMesh>
      {/* Bollard Peaked Brass Cap */}
      <instancedMesh
        ref={(m) => populateBollards(m, 2.34, -1.03)}
        args={[undefined, undefined, colCount]}
        castShadow
      >
        <coneGeometry args={[0.16, 0.13, 8]} />
        <meshStandardMaterial
          map={goldTex.map}
          metalness={0.94}
          roughness={0.22}
        />
      </instancedMesh>
    </group>
  );
};

/**
 * Volumetric God-Ray Skylight Shafts slanting down across the colonnade bays
 */
const VolumetricLightShafts: React.FC<{
  bayCount: number;
  baySpacing: number;
  startZ: number;
  time: number;
}> = ({ bayCount, baySpacing, startZ, time }) => {
  const shaftShader = useMemo(
    () => ({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#FFDDA0') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          // Soft tapered beam widest at bottom, bright at top skylight
          float edgeX = smoothstep(0.0, 0.42, vUv.x) * smoothstep(1.0, 0.58, vUv.x);
          float vertical = pow(vUv.y, 1.35) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
          float shimmer = 0.88 + 0.12 * sin(uTime * 0.9 + vUv.y * 5.0 + vUv.x * 3.0);
          float alpha = edgeX * vertical * 0.085 * shimmer;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    }),
    []
  );
  shaftShader.uniforms.uTime.value = time;

  return (
    <group>
      {Array.from({ length: Math.ceil(bayCount / 2) }, (_, idx) => {
        const z = startZ - idx * baySpacing * 2 - 2.0;
        const xOff = idx % 2 === 0 ? -0.9 : 0.9;
        const tilt = idx % 2 === 0 ? -0.26 : 0.26;
        return (
          <mesh
            key={idx}
            position={[xOff, 2.2, z]}
            rotation={[0, 0, tilt]}
            renderOrder={3}
          >
            <planeGeometry args={[4.4, 9.6]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              uniforms={shaftShader.uniforms}
              vertexShader={shaftShader.vertexShader}
              fragmentShader={shaftShader.fragmentShader}
            />
          </mesh>
        );
      })}
    </group>
  );
};

/**
 * Far-Field Horizon Portal Monument
 * Frames the vanishing point at the end of the corridor so the camera
 * always approaches an awe-inspiring architectural destination.
 */
const DistantHorizonMonument: React.FC<{ z: number; time: number; accentGold: string }> = ({
  z,
  time,
  accentGold,
}) => {
  const goldTex = useMemo(() => getPBRTextures('brushed-gold', 1, 1, 256), []);
  const glowTex = useMemo(() => getRadialGlowTexture(), []);

  return (
    <group position={[0, 0.8, z]}>
      {/* Outer monumental bronze arch ring */}
      <mesh>
        <torusGeometry args={[6.8, 0.42, 20, 64]} />
        <meshStandardMaterial
          map={goldTex.map}
          normalMap={goldTex.normalMap}
          metalness={0.94}
          roughness={0.22}
        />
      </mesh>
      {/* Slowly rotating astrolabe inner halo */}
      <mesh rotation={[0, 0, time * 0.14]}>
        <torusGeometry args={[5.35, 0.12, 16, 64]} />
        <meshStandardMaterial
          color={accentGold}
          emissive={accentGold}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>
      {/* Soft warm portal radiance backdrop */}
      <mesh position={[0, 0, -0.4]}>
        <planeGeometry args={[14, 14]} />
        <meshBasicMaterial
          map={glowTex}
          color="#FFD68A"
          transparent
          opacity={0.34}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Soft distant glow keeps the golden portal framing the twilight horizon cleanly */}
    </group>
  );
};

/**
 * Multi-Layer Soft Bokeh Atmospheric Particles (Deterministic)
 * Uses a soft Gaussian sprite texture for genuine lens-like dust motes.
 */
const AtmosphericBokehField: React.FC<{ time: number; count?: number }> = ({
  time,
  count = 200,
}) => {
  const bokehTex = useMemo(() => getBokehTexture(), []);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r1 = ((i * 9301 + 49297) % 233280) / 233280;
      const r2 = ((i * 7127 + 13107) % 233280) / 233280;
      const r3 = ((i * 3571 + 9187) % 233280) / 233280;
      const driftX = Math.sin(time * 0.55 + i * 1.13) * 0.25;
      arr[i * 3] = (r1 - 0.5) * 14 + driftX;
      arr[i * 3 + 1] = ((r2 * 9.5 + time * 0.28) % 9.5) - 1.8;
      arr[i * 3 + 2] = -r3 * 40 + 4.5;
    }
    return arr;
  }, [time, count]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        map={bokehTex}
        size={0.22}
        color="#FFE29E"
        transparent
        opacity={0.72}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
};

/**
 * Complete Photorealistic 3D Surroundings Orchestrator
 * Drop inside <ThreeCanvas> for instant architectural realism, IBL reflections,
 * dynamic sky, reflecting water basin, vaulted colonnade, and volumetric rays.
 */
export const SceneEnvironment3D: React.FC<SceneEnvironment3DProps> = ({
  time,
  camZ,
  corridorLength = 52,
  accentGold = '#D4AF37',
  accentCyan = '#38BDF8',
  bgColor = '#071021',
}) => {
  const startZ = 10.0;
  const baySpacing = 4.6;
  const bayCount = Math.ceil((corridorLength + 8) / baySpacing);
  const horizonZ = startZ - (corridorLength + 8) + 4;

  return (
    <group>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={['#15253D', 12, 48]} />

      {/* Studio/Cathedral Image-Based Lighting for real metal & glass reflections */}
      <ProceduralIBL />

      {/* Sculpted Three-Point + Hemisphere Lighting Rig */}
      <hemisphereLight args={['#8EC5FC', '#1E1A16', 0.65]} />
      <ambientLight intensity={0.22} color="#C7D8F2" />
      {/* Warm golden key directional light tracking camera for crisp moving shadows */}
      <directionalLight
        position={[7, 11, camZ + 6]}
        intensity={2.4}
        color="#FFF0CC"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={42}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* Cool architectural rim directional light from behind corridor */}
      <directionalLight position={[-8, 6, camZ - 14]} intensity={0.95} color="#7BC4FF" />
      {/* Practical bay accent pools tracking the camera focal area */}
      <pointLight position={[-3.4, 2.4, camZ - 4]} intensity={2.6} color={accentCyan} distance={16} decay={2} />
      <pointLight position={[3.4, 1.8, camZ - 6]} intensity={2.8} color="#FFCF70" distance={16} decay={2} />
      <pointLight position={[0, -0.4, camZ - 11]} intensity={2.2} color="#F5B041" distance={18} decay={2} />

      <AtmosphericSkyDome time={time} bgColor={bgColor} />
      <ReflectingWaterBasin
        time={time}
        bgColor={bgColor}
        bayCount={bayCount}
        baySpacing={baySpacing}
      />
      <CentralCauseway length={corridorLength + 8} startZ={startZ} accentGold={accentGold} />
      <GrandColonnade
        bayCount={bayCount}
        baySpacing={baySpacing}
        startZ={startZ}
        accentGold={accentGold}
        accentCyan={accentCyan}
      />
      <VolumetricLightShafts
        bayCount={bayCount}
        baySpacing={baySpacing}
        startZ={startZ}
        time={time}
      />
      <DistantHorizonMonument z={horizonZ} time={time} accentGold={accentGold} />
      <AtmosphericBokehField time={time} count={200} />
    </group>
  );
};
