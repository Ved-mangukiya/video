import React, { useMemo } from 'react';
import { AgedMaterial } from '../../world/AgedMaterial';
import type { SignLocale } from '../../lifeInMotion/signage';
import { ShopRow } from '../StreetLife';
import type { ShopSpec } from '../streetKit';
import { getSuratPBR } from '../suratTextures';
import { SuratWindow } from './buildings';
import { SHOP_DEPTH } from './worldLayout';

/**
 * Hero Building 2 (West / Left): Corner Tapi Chai House & Surat Looms Arcade
 * Warm ochre stucco, striped muted canvas café awning casting real shadows,
 * half-open corrugated rolling shutter, outdoor teak café seating & kettle.
 */
const ARCADE: ShopSpec[] = [{ kind: 'chai', awning: ['#a4483a', '#e4d6b8'] }, { kind: 'cloth', shutter: 0.42 }];
export const TapiChaiArcade: React.FC<{ locale: SignLocale }> = ({ locale }) => {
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

/** What is sold where. Neighbouring shops never repeat. */
export const SHOPS: Record<string, ShopSpec[]> = {
  WestModern: [{ kind: 'kirana', awning: ['#3d6b52', '#e2d9bf'] }, { kind: 'books' }, { kind: 'tailor', awning: ['#8a5a34', '#d9c9a4'] }],
  WestMid: [{ kind: 'footwear', awning: ['#a4483a', '#e4d6b8'] }, { kind: 'sweets' }, { kind: 'hardware', shutter: 1 }],
  WestFar: [{ kind: 'books', shutter: 1 }, { kind: 'kirana' }, { kind: 'medical' }],
  EastBoutique: [{ kind: 'sweets', awning: ['#b0752e', '#ecdfc0'] }, { kind: 'medical' }, { kind: 'hardware' }],
  EastResidence: [{ kind: 'cloth', awning: ['#34597d', '#dfd8c4'] }, { kind: 'footwear' }, { kind: 'tailor', shutter: 1 }],
  EastMid: [{ kind: 'kirana' }, { kind: 'cloth', awning: ['#7d3440', '#e4d6b8'] }, { kind: 'books' }],
};
