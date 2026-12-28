import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { Human } from '../humans/Human';
import { WARDROBE } from '../humans/wardrobe';
import { Outdoors, SKY } from '../world/Atmosphere';
import { AgedMaterial } from '../world/AgedMaterial';
import { surface, weathered } from '../world/surfaces';
import { Tree } from '../world/Tree';
import { SuratRoad } from './SuratRoad';
import type { SignLocale } from '../lifeInMotion/signage';
import { AutoRickshawGJ05, CommuterBike, CommuterScooter, ParkedSedan } from './SuratVehicles';
import { FrontDetails, ShopRow, StreetLife } from './StreetLife';
import type { ShopSpec } from './streetKit';
import {
  createRoadSignTexture,
  createShopSignTexture,
  createSkylineFacadeTexture,
  createWindowInteriorTexture,
  getSuratPBR,
} from './suratTextures';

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
const KshetrapalHeritageHouse: React.FC<{ locale: SignLocale }> = ({ locale }) => {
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
 * Hero Building 2 (West / Left): Corner Tapi Chai House & Surat Looms Arcade
 * Warm ochre stucco, striped muted canvas café awning casting real shadows,
 * half-open corrugated rolling shutter, outdoor teak café seating & kettle.
 */
const SHOP_DEPTH = 2.3;
const ARCADE: ShopSpec[] = [{ kind: 'chai', awning: ['#a4483a', '#e4d6b8'] }, { kind: 'cloth', shutter: 0.42 }];
const TapiChaiArcade: React.FC<{ locale: SignLocale }> = ({ locale }) => {
  const ochre = useMemo(() => getSuratPBR('plaster-ochre', 2, 2, 256), []);
  const concrete = useMemo(() => getSuratPBR('raw-concrete', 2, 1, 256), []);
  const teak = useMemo(() => getSuratPBR('teak-wood', 1, 1, 128), []);

  return (
    <group name="Building_TapiChaiArcade" position={[-12.6, 0.16, -9.8]}>
      {/* Upper floors; the ground floor is set back behind real shop bays */}
      <mesh position={[0, 6.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[8.0, 6.96, 10.6]} />
        <AgedMaterial map={ochre.map} normalMap={ochre.normalMap} roughnessMap={ochre.roughnessMap} roughness={0.9} />
      </mesh>
      <mesh position={[-SHOP_DEPTH / 2, 1.62, 0]} receiveShadow><boxGeometry args={[8.0 - SHOP_DEPTH, 3.24, 10.6]} /><meshStandardMaterial color="#8d7a5c" roughness={0.95} /></mesh>
      <group position={[4.0, 0, 0]} rotation={[0, Math.PI / 2, 0]}><ShopRow width={10.6} floors={3} floorH={3.35} depth={SHOP_DEPTH} shops={ARCADE} seed={3} locale={locale} pier="#b98f55" rails={false} /></group>
      {/* Concrete structural fascia beams */}
      {[3.4, 6.8, 10.05].map((by) => (
        <mesh key={by} position={[4.08, by, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.26, 0.24, 10.7]} />
          <AgedMaterial map={concrete.map} normalMap={concrete.normalMap} roughness={0.88} />
        </mesh>
      ))}
      {/* Upper Floor Balconies with MS horizontal grille railings */}
      {[3.5, 6.9].map((fy) => (
        <group key={fy} position={[4.45, fy, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.14, 9.6]} />
            <AgedMaterial color="#B5A996" roughness={0.88} />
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
const PIER = { 'plaster-sage': '#98a08d', 'plaster-sandstone': '#b98f78', 'plaster-cream': '#c9bb9d', 'plaster-ochre': '#bd9355', 'raw-concrete': '#a39b8d' } as const;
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

/** Neem in a square kerbed pit on the footpath. */
const NeemTree: React.FC<{ position: [number, number, number]; time: number; seed: number; scale?: number; rotationY?: number }> = ({ position, time, seed, scale = 1, rotationY = 0 }) => (
  <group position={position}>
    {[[0, 0.52, 1.14, 0.1], [0, -0.52, 1.14, 0.1], [0.52, 0, 0.1, 0.94], [-0.52, 0, 0.1, 0.94]].map(([x, z, w, d], i) => (
      <mesh key={i} position={[x, 0.05, z]} castShadow receiveShadow><boxGeometry args={[w, 0.1, d]} /><AgedMaterial color="#9d968a" roughness={0.94} stain={0.6} ageScale={2} /></mesh>
    ))}
    <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[0.96, 0.96]} /><AgedMaterial color="#5b4935" roughness={1} stain={0.9} ageScale={5} /></mesh>
    <Tree position={[0, 0, 0]} time={time} seed={seed} scale={scale} rotationY={rotationY} />
  </group>
);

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
const SuratRoadSign: React.FC<{ position: [number, number, number]; locale: SignLocale }> = ({ position, locale }) => {
  const signTex = useMemo(() => createRoadSignTexture(locale), [locale]);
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
  const texWarm = useMemo(() => createSkylineFacadeTexture('#A8977C', 8, 4), []);
  const texCool = useMemo(() => createSkylineFacadeTexture('#8F9390', 10, 4), []);
  const texOchre = useMemo(() => createSkylineFacadeTexture('#A9805C', 7, 4), []);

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
          {Array.from({ length: Math.floor(h / 3.1) }, (_, f) => (
            <mesh key={f} position={[0, 3.1 * (f + 1), 0]}><boxGeometry args={[w + 0.7, 0.2, d + 0.7]} /><meshStandardMaterial color="#a39c90" roughness={0.95} /></mesh>
          ))}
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

/** What is sold where. Neighbouring shops never repeat. */
const SHOPS: Record<string, ShopSpec[]> = {
  WestModern: [{ kind: 'kirana', awning: ['#3d6b52', '#e2d9bf'] }, { kind: 'books' }, { kind: 'tailor', awning: ['#8a5a34', '#d9c9a4'] }],
  WestMid: [{ kind: 'footwear', awning: ['#a4483a', '#e4d6b8'] }, { kind: 'sweets' }, { kind: 'hardware', shutter: 1 }],
  WestFar: [{ kind: 'books', shutter: 1 }, { kind: 'kirana' }, { kind: 'medical' }],
  EastBoutique: [{ kind: 'sweets', awning: ['#b0752e', '#ecdfc0'] }, { kind: 'medical' }, { kind: 'hardware' }],
  EastResidence: [{ kind: 'cloth', awning: ['#34597d', '#dfd8c4'] }, { kind: 'footwear' }, { kind: 'tailor', shutter: 1 }],
  EastMid: [{ kind: 'kirana' }, { kind: 'cloth', awning: ['#7d3440', '#e4d6b8'] }, { kind: 'books' }],
};

/**
 * Complete Authentic Real-World Surat Street Film Environment
 * Cinematic natural late-afternoon lighting, zero neon/sci-fi, real-world scale.
 */
export const SuratEnvironment: React.FC<{ time: number; wet?: boolean; locale?: SignLocale }> = ({ time, wet = false, locale = 'en' }) => {
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 3, 100, 512), []);
  const ground = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#8F877B', roughness: 0.96, ...surface('plaster', [60, 60]) }), { stain: 0.5, scale: 0.12 }), []);
  const paving = useMemo(() => weathered(new THREE.MeshStandardMaterial({ map: pavers.map, normalMap: pavers.normalMap, roughnessMap: pavers.roughnessMap, roughness: wet ? 0.5 : 0.9, color: wet ? '#9a958f' : '#ffffff' }), { stain: 0.45, scale: 0.35 }), [pavers, wet]);
  const wetness = wet ? 1 : 0;
  const curb = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#A0998E', roughness: 0.92, ...surface('plaster', [1, 60], 1.5) }), { stain: 0.6, scale: 0.8 }), []);

  return (
    <group name="SuratFilmSet">
      <Outdoors look={wet ? SKY.monsoon : SKY.lateAfternoon} time={time} range={18} ahead={13} />
      <SuratRoad isWet={wet} time={time} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -55]} material={ground} receiveShadow>
        <planeGeometry args={[320, 320]} />
      </mesh>
      {/* Clean raised concrete road divider median strip past intersection */}
      <mesh position={[0, 0.08, -42]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.16, 62]} />
        <AgedMaterial color="#9E968B" roughness={0.92} />
      </mesh>

      {/* Paver-block footpaths, top at y = 0.16, with weathered kerbs */}
      {[-6.6, 6.6].map((fx) => (
        <group key={fx}>
          <mesh position={[fx, 0.08, -50]} material={paving} receiveShadow><boxGeometry args={[4.0, 0.16, 145]} /></mesh>
          <mesh position={[fx > 0 ? 4.55 : -4.55, 0.09, -50]} material={curb} receiveShadow castShadow><boxGeometry args={[0.2, 0.18, 145]} /></mesh>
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
      <KshetrapalHeritageHouse locale={locale} />
      <TapiChaiArcade locale={locale} />
      <SuratiBuildingBlock
        name="Building_WestModern_G4"
        locale={locale}
        shops={SHOPS.WestModern}
        position={[-12.8, 0.16, -22.5]}
        facing="east"
        widthZ={12.8}
        floors={5}
        preset="plaster-sage"
        seedOffset={1}
      />
      <SuratiBuildingBlock
        name="Building_WestMid_G4"
        locale={locale}
        shops={SHOPS.WestMid}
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
        locale={locale}
        shops={SHOPS.WestFar}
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
        locale={locale}
        shops={SHOPS.EastBoutique}
        position={[12.8, 0.16, 1.5]}
        facing="west"
        widthZ={13.2}
        floors={4}
        preset="raw-concrete"
        tint="#e6d6bf"
        hasBrickAccent
        seedOffset={4}
      />
      <SuratiBuildingBlock
        name="Building_EastResidence_G3"
        locale={locale}
        shops={SHOPS.EastResidence}
        position={[12.8, 0.16, -12.8]}
        facing="west"
        widthZ={12.4}
        floors={3}
        preset="plaster-sandstone"
        seedOffset={2}
      />
      <SuratiBuildingBlock
        name="Building_EastMid_G4"
        locale={locale}
        shops={SHOPS.EastMid}
        position={[12.8, 0.16, -28.0]}
        facing="west"
        widthZ={15.0}
        floors={5}
        preset="plaster-cream"
        seedOffset={5}
      />
      <SuratiBuildingBlock
        name="Building_EastFar_G4"
        locale={locale}
        position={[13.0, 0.16, -45.5]}
        facing="west"
        widthZ={16.0}
        floors={4}
        preset="plaster-ochre"
        seedOffset={1}
      />

      {/* Organic Neem Trees framing the boulevard with natural dappled shade */}
      <NeemTree time={time} seed={2} position={[-5.35, 0.16, 3.2]} scale={1.08} rotationY={0.4} />
      <NeemTree time={time} seed={3} position={[-5.35, 0.16, -16.8]} scale={1.18} rotationY={2.1} />
      <NeemTree time={time} seed={1} position={[5.35, 0.16, -2.2]} scale={1.12} rotationY={1.3} />
      <NeemTree time={time} seed={2} position={[5.35, 0.16, -21.5]} scale={1.02} rotationY={3.8} />
      <NeemTree time={time} seed={3} position={[-5.35, 0.16, -34.0]} scale={1.06} rotationY={0.9} />
      <NeemTree time={time} seed={1} position={[5.35, 0.16, -38.5]} scale={1.1} rotationY={2.7} />

      {/* Boulevard Streetlights & Restrained Catenary Overhead Utility Wires */}
      <StreetLampPole position={[-4.95, 0.16, -4.2]} armDir={1} />
      <StreetLampPole position={[-4.95, 0.16, -23.5]} armDir={1} />
      <StreetLampPole position={[4.95, 0.16, -11.5]} armDir={-1} />
      <StreetLampPole position={[4.95, 0.16, -31.5]} armDir={-1} />
      <OverheadWire from={[-4.95, 6.45, -4.2]} to={[-4.95, 6.45, -23.5]} sag={0.62} />
      <OverheadWire from={[-4.95, 6.22, -4.2]} to={[-4.95, 6.22, -23.5]} sag={0.74} />
      <OverheadWire from={[4.95, 6.35, -11.5]} to={[4.95, 6.35, -31.5]} sag={0.65} />

      {/* Authentic Green/White IRC Surat Directional Road Sign (clear of tree canopy) */}
      <SuratRoadSign position={[5.1, 0.16, -13.6]} locale={locale} />

      {/* Parked vehicles on the road (y = 0). Those further off use the light version. */}
      <AutoRickshawGJ05 position={[-2.75, 0, -4.2]} rotationY={0.14} plateNumber="AX 4821" wetness={wetness} />
      <CommuterScooter position={[-3.55, 0, -8.6]} rotationY={0.5} bodyColor="#5F666C" wetness={wetness} />
      <CommuterBike position={[-3.6, 0, -9.75]} rotationY={0.46} wetness={wetness} />
      <CommuterBike position={[-3.55, 0, -10.8]} rotationY={0.52} bodyColor="#23262b" plateNumber="BK 7316" wetness={wetness} detail="far" />
      <CommuterScooter position={[3.45, 0, -10.8]} rotationY={-2.7} bodyColor="#75413B" plateNumber="SC 5528" wetness={wetness} />
      <CommuterBike position={[3.5, 0, -12.0]} rotationY={-2.62} bodyColor="#2b4a70" plateNumber="BK 1140" wetness={wetness} />
      <ParkedSedan position={[2.85, 0, -18.5]} rotationY={Math.PI} bodyColor="#9DA1A4" wetness={wetness} />
      <ParkedSedan position={[-2.95, 0, -21.5]} bodyColor="#5e1c1a" plateNumber="CD 3390" wetness={wetness} detail="far" />
      <AutoRickshawGJ05 position={[2.65, 0, -32.0]} rotationY={Math.PI - 0.08} plateNumber="BT 2093" wetness={wetness} detail="far" />
      <AutoRickshawGJ05 position={[-2.75, 0, -31.0]} rotationY={0.06} plateNumber="AT 6057" wetness={wetness} detail="far" />
      <CommuterScooter position={[-3.5, 0, -26.4]} rotationY={0.45} bodyColor="#c9c4b4" plateNumber="SC 8204" wetness={wetness} detail="far" />
      <StreetLife time={time} locale={locale} wet={wet} />

      {/* People on the footpaths (y = 0.16). Walkers move at exactly the speed their feet expect. */}
      <Human name="NPC_ChaiElder" who="man_elder" outfit={WARDROBE.chaiElder} action="chai-sip" position={[-6.45, 0.16, -7.25]} rotationY={2.5} time={time} phase={0.3} stoop={0.05} breeze={[0.3, 0, 0.4]} />
      <Human name="NPC_ChaiFriend" who="man_broad" outfit={WARDROBE.chaiFriend} action="conversation" position={[-6.2, 0.16, -8.35]} rotationY={-0.35} time={time} phase={1.4} />
      <Human name="NPC_WalkerWest" who="man_slim" outfit={WARDROBE.walkerWest} action="walk" speed={0.95} position={[-6.45, 0.16, 0.2 - time * 0.95]} rotationY={Math.PI} time={time} phase={0.8} />
      <Human name="NPC_AutoPassenger" who="woman_mid" outfit={WARDROBE.autoPassenger} action="stand" position={[-5.35, 0.16, -3.55]} rotationY={1.0} time={time} phase={2.2} breeze={[0.5, 0, 0.5]} />
      <Human name="NPC_WalkerEast" who="woman_young" outfit={WARDROBE.walkerEast} action="walk" speed={0.9} position={[6.25, 0.16, -14.5 + time * 0.9]} time={time} phase={3.1} breeze={[0.4, 0, 0]} />

      {/* Distant Surat Apartment Skyline */}
      <DistantSuratSkyline />
    </group>
  );
};
