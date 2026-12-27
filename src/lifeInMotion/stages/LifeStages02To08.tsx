import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { getSuratPBR } from '../../surat/suratTextures';
import { Protagonist3D } from '../characterSystem';
import { AmbientBird, CeilingFan, ClothCurtain } from '../physicsSystems';

/** Shared Indian family room architectural shell showing continuity across Stages 02, 05, 07, and 08 */
const FamilyHomeRoomShell: React.FC<{
  wallColor: string;
  floorColor: string;
  time: number;
  curtainColor?: string;
  wind?: number;
}> = ({ wallColor, floorColor, time, curtainColor = '#E2DDD0', wind = 0.14 }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="SharedFamilyRoomShell">
      {/* Mosaic / Terrazzo Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[8.4, 7.6]} />
        <meshStandardMaterial color={floorColor} roughness={0.62} />
      </mesh>
      {/* Back Wall with Open Balcony Window Letting Natural Sunlight Pour In */}
      <mesh position={[-2.6, 1.7, -3.7]} receiveShadow>
        <boxGeometry args={[3.2, 3.4, 0.22]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[2.6, 1.7, -3.7]} receiveShadow>
        <boxGeometry args={[3.2, 3.4, 0.22]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.45, -3.7]} receiveShadow>
        <boxGeometry args={[2.0, 0.9, 0.22]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.95, -3.7]} receiveShadow>
        <boxGeometry args={[2.0, 0.9, 0.22]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      {/* Teak Window Frame */}
      <mesh position={[-1.0, 1.7, -3.7]}>
        <boxGeometry args={[0.08, 1.68, 0.26]} />
        <meshStandardMaterial map={teak.map} roughness={0.72} />
      </mesh>
      <mesh position={[1.0, 1.7, -3.7]}>
        <boxGeometry args={[0.08, 1.68, 0.26]} />
        <meshStandardMaterial map={teak.map} roughness={0.72} />
      </mesh>
      {/* Left & Right Walls + Ceiling */}
      <mesh position={[-4.2, 1.7, 0]} receiveShadow>
        <boxGeometry args={[0.22, 3.4, 7.6]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[4.2, 1.7, 0]} receiveShadow>
        <boxGeometry args={[0.22, 3.4, 7.6]} />
        <meshStandardMaterial color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.4, 0]}>
        <boxGeometry args={[8.6, 0.2, 7.8]} />
        <meshStandardMaterial color="#E5DFD2" roughness={0.92} />
      </mesh>
      {/* Wind-Driven Pinned Cloth Curtains */}
      <ClothCurtain position={[-0.78, 1.65, -3.48]} width={0.75} height={2.15} color={curtainColor} opacity={0.88} windStrength={wind} time={time} />
      <ClothCurtain position={[0.78, 1.65, -3.48]} width={0.75} height={2.15} color={curtainColor} opacity={0.88} windStrength={wind} time={time + 0.9} />
      {/* Classic Indian Ceiling Fan */}
      <CeilingFan position={[0, 3.02, -0.4]} time={time} speed={2.2} />
    </group>
  );
};

/** STAGE 02 — INFANCY: FIRST HOME (Surat 2BHK Flat) */
export const Stage02InfancyHome: React.FC<{ time: number }> = ({ time }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage02_InfancyHome">
      <color attach="background" args={['#DCE2E4']} />
      <hemisphereLight args={['#D2DEE8', '#8B7D6B', 0.95]} />
      <directionalLight position={[5, 6, -12]} intensity={2.7} color="#FFF2DC" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <pointLight position={[0, 2.6, 1.2]} intensity={1.1} color="#FFF0D6" distance={10} />

      <FamilyHomeRoomShell wallColor="#D9D1C3" floorColor="#BDB6A8" time={time} curtainColor="#DFD8CB" wind={0.14} />

      {/* Wooden Teak Baby Crib / Cradle */}
      <group position={[-0.4, 0, -1.2]}>
        <RoundedBox args={[0.92, 0.08, 1.38]} radius={0.02} position={[0, 0.45, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#D8CFC0" roughness={0.92} />
        </RoundedBox>
        {[-0.44, 0.44].map((x) =>
          [-0.66, 0.66].map((z) => (
            <mesh key={`${x}-${z}`} position={[x, 0.5, z]} castShadow>
              <boxGeometry args={[0.06, 1.0, 0.06]} />
              <meshStandardMaterial map={teak.map} roughness={0.68} />
            </mesh>
          ))
        )}
        {/* Slatted wooden crib rails */}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[0.44, 0.68, -0.5 + i * 0.165]}>
            <cylinderGeometry args={[0.014, 0.014, 0.46, 8]} />
            <meshStandardMaterial map={teak.map} roughness={0.7} />
          </mesh>
        ))}
        {/* Serene Swaddled Newborn Infant */}
        <Protagonist3D age="newborn" position={[0, 0.48, -0.1]} time={time} />
      </group>

      {/* Wooden Almirah Wardrobe & Framed Family Photo */}
      <mesh position={[3.2, 1.15, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 2.3, 0.65]} />
        <meshStandardMaterial map={teak.map} roughness={0.72} />
      </mesh>
      <mesh position={[-3.95, 1.8, -0.5]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[0.82, 0.56, 0.04]} />
        <meshStandardMaterial color="#5A4636" roughness={0.78} />
      </mesh>
      {/* Toy block & feeding bottle on low stool */}
      <mesh position={[1.15, 0.25, -1.6]} castShadow>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshStandardMaterial map={teak.map} roughness={0.74} />
      </mesh>
      <mesh position={[1.15, 0.58, -1.6]}>
        <cylinderGeometry args={[0.04, 0.045, 0.16, 12]} />
        <meshPhysicalMaterial color="#ECEAE2" transparent opacity={0.8} roughness={0.22} />
      </mesh>

      {/* Mother standing gently beside cradle */}
      <Protagonist3D age="young-adulthood" position={[0.68, 0, -0.75]} rotationY={-1.9} pose="stand" time={time} phase={0.7} />
    </group>
  );
};

/** STAGE 03 — EARLY CHILDHOOD (Residential Courtyard & Play Area) */
export const Stage03Childhood: React.FC<{ time: number }> = ({ time }) => {
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 4, 4, 256), []);
  const brick = useMemo(() => getSuratPBR('brick-weathered', 4, 1, 256), []);
  return (
    <group name="Stage03_EarlyChildhood">
      <color attach="background" args={['#DCE2E4']} />
      <fog attach="fog" args={['#DCE2E4', 18, 65]} />
      <hemisphereLight args={['#CADAE8', '#8B8071', 0.95]} />
      <directionalLight position={[-14, 14, 12]} intensity={2.8} color="#FFF2DA" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      {/* Courtyard Pavers */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial map={pavers.map} normalMap={pavers.normalMap} roughness={0.88} />
      </mesh>
      {/* Low Compound Wall */}
      <mesh position={[0, 0.75, -6.5]} castShadow receiveShadow>
        <boxGeometry args={[16, 1.5, 0.3]} />
        <meshStandardMaterial map={brick.map} normalMap={brick.normalMap} roughness={0.92} />
      </mesh>
      {/* Muted Toy Blocks & Rubber Ball */}
      <mesh position={[-0.75, 0.14, -1.2]} rotation={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.28, 0.28, 0.28]} />
        <meshStandardMaterial color="#9E5242" roughness={0.82} />
      </mesh>
      <mesh position={[-0.4, 0.11, -1.0]} rotation={[0, -0.4, 0]} castShadow>
        <boxGeometry args={[0.22, 0.22, 0.22]} />
        <meshStandardMaterial color="#587058" roughness={0.82} />
      </mesh>
      <mesh position={[0.95, 0.18, -1.4]} castShadow>
        <sphereGeometry args={[0.18, 18, 16]} />
        <meshStandardMaterial color="#B55B44" roughness={0.62} />
      </mesh>
      {/* Perched Bird on Courtyard Compound Wall */}
      <AmbientBird position={[2.2, 1.58, -6.45]} rotationY={-0.6} mode="perched" time={time} />
      <AmbientBird position={[-1.8, 1.58, -6.45]} rotationY={0.4} mode="perched" time={time} phase={1.5} />

      {/* Protagonist Age 4 Walking Playfully */}
      <Protagonist3D age="early-childhood" position={[Math.sin(time * 0.45) * 0.6, 0, -0.8]} rotationY={0.45} pose="walk" time={time} />
    </group>
  );
};

/** STAGE 04 — SCHOOL YEARS (Classic Surat Classroom) */
export const Stage04School: React.FC<{ time: number }> = ({ time }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage04_SchoolYears">
      <color attach="background" args={['#CFC7B8']} />
      <hemisphereLight args={['#CED6DC', '#7E7264', 0.92]} />
      <directionalLight position={[10, 8, 8]} intensity={2.4} color="#FFF1D6" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#ACA596" roughness={0.78} />
      </mesh>
      {/* Back Classroom Wall + Green Chalkboard */}
      <mesh position={[0, 1.8, -4.6]} receiveShadow>
        <boxGeometry args={[10, 3.6, 0.2]} />
        <meshStandardMaterial color="#D4CEBE" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.65, -4.46]}>
        <boxGeometry args={[4.4, 1.45, 0.06]} />
        <meshStandardMaterial color="#274032" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.9, -4.38]}>
        <boxGeometry args={[4.5, 0.08, 0.14]} />
        <meshStandardMaterial map={teak.map} roughness={0.72} />
      </mesh>
      {/* Student Wooden Desk-Bench Rows */}
      {[-1.9, 0.0, 1.9].map((dx) =>
        [-2.2, -0.4].map((dz) => (
          <group key={`${dx}-${dz}`} position={[dx, 0, dz]}>
            <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.25, 0.055, 0.56]} />
              <meshStandardMaterial map={teak.map} roughness={0.72} />
            </mesh>
            <mesh position={[0, 0.36, 0]} castShadow>
              <boxGeometry args={[1.15, 0.72, 0.05]} />
              <meshStandardMaterial color="#404548" roughness={0.62} />
            </mesh>
            {/* Steel tiffin & notebook on center desk */}
            {dx === 0 && dz === -0.4 && (
              <>
                <mesh position={[-0.25, 0.77, 0]} castShadow>
                  <boxGeometry args={[0.26, 0.03, 0.34]} />
                  <meshStandardMaterial color="#E6DFCE" roughness={0.9} />
                </mesh>
                <mesh position={[0.28, 0.81, -0.05]}>
                  <cylinderGeometry args={[0.07, 0.07, 0.12, 12]} />
                  <meshStandardMaterial color="#A8B0B2" metalness={0.85} roughness={0.32} />
                </mesh>
              </>
            )}
          </group>
        ))
      )}
      <CeilingFan position={[0, 3.2, -1.6]} time={time} speed={2.9} />

      {/* Protagonist Age 11 in Indian School Uniform */}
      <Protagonist3D age="school-years" position={[0, 0, 0.1]} rotationY={Math.PI} pose="sit" time={time} />
    </group>
  );
};

/** STAGE 05 — ADOLESCENCE (Teenage Study Bedroom) */
export const Stage05Adolescence: React.FC<{ time: number }> = ({ time }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage05_Adolescence">
      <color attach="background" args={['#D8CCB8']} />
      <hemisphereLight args={['#C6D5E4', '#867866', 0.88]} />
      <directionalLight position={[8, 7, -10]} intensity={2.6} color="#FFEBD0" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      <FamilyHomeRoomShell wallColor="#CFCBC0" floorColor="#B6B0A4" time={time} curtainColor="#B8C0C4" wind={0.18} />

      {/* Study Desk with Laptop & Books */}
      <group position={[0, 0, -2.1]}>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.65, 0.06, 0.78]} />
          <meshStandardMaterial map={teak.map} roughness={0.68} />
        </mesh>
        {[-0.72, 0.72].map((lx) => (
          <mesh key={lx} position={[lx, 0.37, 0]} castShadow>
            <boxGeometry args={[0.06, 0.74, 0.68]} />
            <meshStandardMaterial color="#3A3D40" roughness={0.62} />
          </mesh>
        ))}
        {/* Open Laptop */}
        <mesh position={[-0.1, 0.78, -0.05]}>
          <boxGeometry args={[0.38, 0.02, 0.26]} />
          <meshStandardMaterial color="#35383B" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[-0.1, 0.9, -0.18]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.38, 0.25, 0.015]} />
          <meshStandardMaterial color="#252B30" emissive="#4E6575" emissiveIntensity={0.35} />
        </mesh>
        {/* Book stack */}
        <mesh position={[0.48, 0.82, 0.05]} castShadow>
          <boxGeometry args={[0.24, 0.1, 0.32]} />
          <meshStandardMaterial color="#6C5242" roughness={0.85} />
        </mesh>
      </group>
      {/* Bookshelf */}
      <mesh position={[-3.2, 1.0, -2.2]} castShadow>
        <boxGeometry args={[0.45, 2.0, 1.5]} />
        <meshStandardMaterial map={teak.map} roughness={0.74} />
      </mesh>

      {/* Protagonist Age 16 Studying with Headphones */}
      <Protagonist3D age="adolescence" position={[0, 0, -1.35]} rotationY={Math.PI} pose="study" time={time} />
    </group>
  );
};

/** STAGE 06 — YOUNG ADULTHOOD (Modern Surat Architectural Office) */
export const Stage06YoungAdulthood: React.FC<{ time: number }> = ({ time }) => {
  const concrete = useMemo(() => getSuratPBR('raw-concrete', 2, 1, 256), []);
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage06_YoungAdulthood">
      <color attach="background" args={['#DDD0BA']} />
      <hemisphereLight args={['#C6D5E4', '#867B6C', 0.92]} />
      <directionalLight position={[12, 10, 6]} intensity={2.75} color="#FFF0D4" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial color="#9C9A92" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.9, -4.4]} receiveShadow>
        <boxGeometry args={[12, 3.8, 0.24]} />
        <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} roughness={0.86} />
      </mesh>
      {/* Work Desk & Dual Monitors */}
      <group position={[0, 0, -1.4]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.06, 0.9]} />
          <meshStandardMaterial map={teak.map} roughness={0.62} />
        </mesh>
        {[-0.36, 0.36].map((mx) => (
          <mesh key={mx} position={[mx, 1.06, -0.22]} rotation={[0, mx > 0 ? -0.18 : 0.18, 0]}>
            <boxGeometry args={[0.62, 0.38, 0.025]} />
            <meshStandardMaterial color="#1F2428" emissive="#475A66" emissiveIntensity={0.28} />
          </mesh>
        ))}
      </group>
      {/* Protagonist Age 25 */}
      <Protagonist3D age="young-adulthood" position={[0, 0, -0.65]} rotationY={Math.PI} pose="study" time={time} />
    </group>
  );
};

/** STAGE 07 — MATURE ADULTHOOD & FAMILY LIFE */
export const Stage07FamilyLife: React.FC<{ time: number }> = ({ time }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage07_FamilyLife">
      <color attach="background" args={['#D8C2A2']} />
      <hemisphereLight args={['#B8C4D4', '#8A7358', 0.88]} />
      <directionalLight position={[14, 7, -10]} intensity={2.9} color="#FFE1B0" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      <FamilyHomeRoomShell wallColor="#D8CDB9" floorColor="#B3AA9A" time={time} curtainColor="#DFD4BE" wind={0.12} />

      {/* Warm Family Dining Table */}
      <group position={[0, 0, -0.8]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.07, 1.1]} />
          <meshStandardMaterial map={teak.map} roughness={0.64} />
        </mesh>
        {[-0.86, 0.86].map((lx) =>
          [-0.44, 0.44].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.38, lz]} castShadow>
              <boxGeometry args={[0.07, 0.76, 0.07]} />
              <meshStandardMaterial map={teak.map} roughness={0.68} />
            </mesh>
          ))
        )}
      </group>

      {/* Protagonist Age 43 + Spouse + Young Child */}
      <Protagonist3D age="family-life" position={[-0.95, 0, -0.2]} rotationY={1.1} pose="stand" time={time} phase={0.2} />
      <Protagonist3D age="young-adulthood" position={[0.92, 0, -0.35]} rotationY={-1.2} pose="stand" time={time} phase={1.3} />
      <Protagonist3D age="early-childhood" position={[0.2, 0, 0.45]} rotationY={0.4} pose="stand" time={time} phase={2.1} />
    </group>
  );
};

/** STAGE 08 — OLD AGE (Quiet Lived-In Home in Late-Afternoon Sun; NO death imagery) */
export const Stage08OldAge: React.FC<{ time: number }> = ({ time }) => {
  const teak = useMemo(() => getSuratPBR('teak-wood', 2, 1, 128), []);
  return (
    <group name="Stage08_OldAge">
      <color attach="background" args={['#D8C2A2']} />
      <fog attach="fog" args={['#D8C2A2', 12, 42]} />
      <hemisphereLight args={['#B8C4D4', '#8A7358', 0.84]} />
      <directionalLight position={[12, 5.5, -11]} intensity={3.1} color="#FFDFAA" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <pointLight position={[0, 2.4, 1.2]} intensity={2.2} color="#FFE4BC" distance={12} decay={2} />

      <FamilyHomeRoomShell wallColor="#CFC2AC" floorColor="#A39988" time={time} curtainColor="#E0D4BD" wind={0.1} />

      {/* Grounded Aged Wooden Armchair facing late-afternoon window */}
      <group position={[-0.85, 0, -1.35]} rotation={[0, 0.35, 0]}>
        {/* 4 solid teak legs touching y = 0 */}
        {[-0.31, 0.31].map((lx) =>
          [-0.29, 0.29].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.2, lz]} castShadow receiveShadow>
              <boxGeometry args={[0.065, 0.4, 0.065]} />
              <meshStandardMaterial map={teak.map} roughness={0.78} />
            </mesh>
          ))
        )}
        {/* Wooden armrests & front posts */}
        {[-0.33, 0.33].map((ax) => (
          <group key={ax}>
            <mesh position={[ax, 0.62, 0]} castShadow>
              <boxGeometry args={[0.075, 0.055, 0.66]} />
              <meshStandardMaterial map={teak.map} roughness={0.74} />
            </mesh>
            <mesh position={[ax, 0.5, 0.29]} castShadow>
              <boxGeometry args={[0.055, 0.24, 0.055]} />
              <meshStandardMaterial map={teak.map} roughness={0.76} />
            </mesh>
          </group>
        ))}
        {/* Seat cushion & backrest */}
        <RoundedBox args={[0.68, 0.12, 0.66]} radius={0.03} position={[0, 0.43, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#7C644C" roughness={0.86} />
        </RoundedBox>
        <RoundedBox args={[0.68, 0.72, 0.12]} radius={0.03} position={[0, 0.82, -0.28]} castShadow>
          <meshStandardMaterial color="#7C644C" roughness={0.86} />
        </RoundedBox>
      </group>
      {/* Aged Wooden Cupboard & Family Photo Wall */}
      <mesh position={[3.1, 1.15, -2.4]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 2.3, 0.65]} />
        <meshStandardMaterial map={teak.map} roughness={0.78} />
      </mesh>
      {/* Subtle wall clock & old photographs */}
      <mesh position={[-3.95, 2.2, -1.4]} rotation={[0, Math.PI / 2, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 24]} />
        <meshStandardMaterial color="#DDD6C6" roughness={0.68} />
      </mesh>
      {[-0.2, 0.65, 1.45].map((pz) => (
        <mesh key={pz} position={[-3.95, 1.55, pz]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[0.58, 0.42, 0.03]} />
          <meshStandardMaterial color="#5A4838" roughness={0.82} />
        </mesh>
      ))}
      {/* Quiet perched pigeon on open window sill */}
      <AmbientBird position={[0.55, 0.96, -3.6]} rotationY={-0.6} mode="perched" time={time} />

      {/* Dignified Elderly Protagonist (Age 76) with Silver Hair, Glasses, Shawl & Wooden Cane */}
      <Protagonist3D age="old-age" position={[0.35, 0, -1.2]} rotationY={Math.PI + 0.28} pose="cane-walk" time={time} />
    </group>
  );
};
