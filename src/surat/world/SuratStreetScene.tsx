import React from 'react';
import { Human } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import type { SignLocale } from '../../lifeInMotion/signage';
import { StreetLife } from '../StreetLife';
import { AutoRickshawGJ05, CommuterBike, CommuterScooter, ParkedSedan } from '../SuratVehicles';
import { KshetrapalHeritageHouse, SuratiBuildingBlock } from './buildings';
import { Footpaths, GroundSkirt, useGroundSurfaces } from './footpath';
import { StreetLighting } from './lighting';
import { DrainGrates, RoadMedian, SuratRoad } from './road';
import { SHOPS, TapiChaiArcade } from './shops';
import { DistantSuratSkyline } from './skyline';
import { Dustbin, OverheadWire, StreetLampPole, SuratRoadSign } from './streetFurniture';
import { NeemTree } from './vegetation';

/**
 * Complete Authentic Real-World Surat Street Film Environment
 * Cinematic natural late-afternoon lighting, zero neon/sci-fi, real-world scale.
 */
export const SuratEnvironment: React.FC<{ time: number; wet?: boolean; locale?: SignLocale }> = ({ time, wet = false, locale = 'en' }) => {
  const surfaces = useGroundSurfaces(wet), wetness = wet ? 1 : 0;

  return (
    <group name="SuratFilmSet">
      <StreetLighting time={time} wet={wet} />
      <SuratRoad isWet={wet} time={time} />
      <GroundSkirt surfaces={surfaces} />
      <RoadMedian />
      <Footpaths surfaces={surfaces} />
      <DrainGrates />
      <Dustbin />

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
