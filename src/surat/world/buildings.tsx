import React, { useMemo } from 'react';
import { AgedMaterial } from '../../world/AgedMaterial';
import type { SignLocale } from '../../lifeInMotion/signage';
import { FrontDetails, ShopRow } from '../StreetLife';
import type { ShopSpec } from '../streetKit';
import { createShopSignTexture, createWindowInteriorTexture, getSuratPBR } from '../suratTextures';
import { SHOP_DEPTH } from './worldLayout';

/** Recessed authentic Indian window with dark frame, interior depth curtain texture, glass pane & chhajja sun-hood */
export const SuratWindow: React.FC<{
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
export const KshetrapalHeritageHouse: React.FC<{ locale: SignLocale }> = ({ locale }) => {
  const cream = useMemo(() => getSuratPBR('plaster-cream', 2, 2, 256), []);
  const brick = useMemo(() => getSuratPBR('brick-weathered', 3, 1, 256), []);
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 256), []);
  const tiles = useMemo(() => getSuratPBR('mangalore-tiles', 4, 1, 256), []);
  const signTex = useMemo(
    () => createShopSignTexture(locale === 'hi' ? 'शेठ हाउस' : 'SHETH HOUSE', locale === 'hi' ? 'શેઠ હાઉસ · ક્ષેત્રપાલ શેરી' : 'KSHETRAPAL STREET', '#2A332E', '#EAE2D2', '#C2A36B'),
    [locale]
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
        <AgedMaterial map={brick.map} normalMap={brick.normalMap} roughnessMap={brick.roughnessMap} roughness={0.92} />
      </mesh>
      {/* Molded Art-Deco horizontal stucco floor cornices */}
      {[3.45, 6.9, 10.45].map((cy, i) => (
        <mesh key={i} position={[4.08, cy, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.32, i === 2 ? 0.34 : 0.22, 11.55]} />
          <AgedMaterial color="#C8BBA2" roughness={0.88} />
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
          <AgedMaterial color="#B5A68C" roughness={0.88} />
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
        <AgedMaterial color="#AEA28D" roughness={0.9} />
      </mesh>
      {/* Mangalore-tiled sloping heritage eave awning over ground floor */}
      <mesh position={[4.68, 3.22, 0]} rotation={[0, 0, -0.34]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.1, 11.2]} />
        <AgedMaterial map={tiles.map} normalMap={tiles.normalMap} roughnessMap={tiles.roughnessMap} roughness={0.86} />
      </mesh>
      {/* Ground floor flanked louvered windows */}
      <SuratWindow position={[4.0, 1.85, 2.8]} rotationY={Math.PI / 2} width={1.45} height={1.65} variant={0} hasShutters hasHood={false} />
      <SuratWindow position={[4.0, 1.85, -4.5]} rotationY={Math.PI / 2} width={1.3} height={1.55} variant={2} hasShutters hasHood={false} />

      {/* First Floor Cantilevered Balcony with Turned Dark Teakwood Railings */}
      <group position={[4.55, 3.65, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.16, 8.6]} />
          <AgedMaterial color="#C8BBA2" roughness={0.88} />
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
        <AgedMaterial color="#C8BBA2" roughness={0.9} />
      </mesh>
      <mesh position={[3.6, 10.95, 3.2]} castShadow>
        <cylinderGeometry args={[0.48, 0.48, 0.98, 16]} />
        <meshStandardMaterial color="#2C2E30" roughness={0.68} />
      </mesh>
    </group>
  );
};

/**
 * Reusable Asymmetric Surati Residential / Commercial Mid-Rise Block
 * Used for midground variety & opposite street frontage (never identical clones).
 */
const PIER = { 'plaster-sage': '#98a08d', 'plaster-sandstone': '#b98f78', 'plaster-cream': '#c9bb9d', 'plaster-ochre': '#bd9355', 'raw-concrete': '#a39b8d' } as const;
export const SuratiBuildingBlock: React.FC<{
  name: string;
  position: [number, number, number];
  facing: 'east' | 'west';
  widthZ: number;
  depthX?: number;
  floors: number;
  preset: 'plaster-sage' | 'plaster-sandstone' | 'plaster-cream' | 'plaster-ochre' | 'raw-concrete';
  hasBrickAccent?: boolean;
  seedOffset?: number;
  /** Shops along the ground floor; without them the ground floor has windows. */
  shops?: ShopSpec[];
  locale: SignLocale;
  tint?: string;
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
  shops,
  locale,
  tint = '#ffffff',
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
      {/* Main volume; above shops the ground floor is set back behind them */}
      <mesh position={[0, shops ? (totalH + floorH) / 2 : totalH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[depthX, shops ? totalH - floorH : totalH, widthZ]} />
        <AgedMaterial color={tint} map={matTex.map} normalMap={matTex.normalMap} roughnessMap={matTex.roughnessMap} roughness={0.9} stain={0.5} ageScale={0.35} />
      </mesh>
      {shops && <mesh position={[(-signDir * SHOP_DEPTH) / 2, floorH / 2, 0]} receiveShadow><boxGeometry args={[depthX - SHOP_DEPTH, floorH, widthZ]} /><meshStandardMaterial color="#8a7f6e" roughness={0.95} /></mesh>}
      <group position={[faceX, 0, 0]} rotation={[0, rotY, 0]}>
        {shops ? <ShopRow width={widthZ} floors={floors} floorH={floorH} depth={SHOP_DEPTH} shops={shops} seed={seedOffset + 11} locale={locale} pier={PIER[preset]} /> : <FrontDetails width={widthZ} floors={floors} floorH={floorH} seed={seedOffset + 11} />}
      </group>
      {/* Optional weathered brick feature bay */}
      {hasBrickAccent && (
        <mesh position={[faceX + signDir * 0.04, totalH * 0.62, widthZ * 0.24]} castShadow receiveShadow>
          <boxGeometry args={[0.14, totalH * 0.66, widthZ * 0.34]} />
          <AgedMaterial map={brickTex.map} normalMap={brickTex.normalMap} roughnessMap={brickTex.roughnessMap} roughness={0.92} />
        </mesh>
      )}
      {/* Parapet coping cap */}
      <mesh position={[0, totalH + 0.45, 0]} castShadow>
        <boxGeometry args={[depthX + 0.16, 0.9, widthZ + 0.16]} />
        <AgedMaterial color="#B5ABA0" roughness={0.9} />
      </mesh>
      {/* Rooftop overhead water tank (iconic Indian skyline signature) */}
      <mesh position={[-signDir * 1.4, totalH + 1.35, -widthZ * 0.2]} castShadow>
        <cylinderGeometry args={[0.58, 0.58, 1.15, 16]} />
        <meshStandardMaterial color="#2D3033" roughness={0.7} />
      </mesh>
      {/* Lift/stair bulkhead */}
      <mesh position={[signDir * 0.6, totalH + 1.75, widthZ * 0.2]} castShadow>
        <boxGeometry args={[2.8, 1.9, 3.0]} />
        <AgedMaterial color="#9E978B" roughness={0.9} />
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
                  <AgedMaterial color="#BDB3A4" roughness={0.88} />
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
            {!(shops && fl === 0) && Array.from({ length: cols }, (_, ci) => {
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
