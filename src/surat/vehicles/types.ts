export type V3 = [number, number, number];
export type VehicleDetailLevel = 'hero' | 'far';
export type VehicleLocale = 'en' | 'hi';
export type ScriptVariant = 'devanagari' | 'gujarati';
export type WheelRimStyle = 'steel-dish' | 'spoke-wire' | 'alloy-5-twin' | 'commercial-steel';
export type BrakeType = 'drum' | 'disc' | 'disc-ventilated' | 'none';
export type EnvPreset = 'surat-daylight' | 'surat-overcast' | 'studio-qa' | 'hospital-bay' | 'hospital-bay-wet' | 'dusk-amber';

export interface LocalizedSignageConfig {
  /** 'en' = English boards; 'hi' = Hindi (Devanagari) or Gujarati boards. */
  locale: VehicleLocale;
  indicScript?: ScriptVariant;
  primaryText?: string;
  secondaryText?: string;
  /** Generic service tag only: never a phone number or a real organisation. */
  serviceLine?: string;
  /** Bonnet lettering reversed so drivers ahead can read it in their mirror. */
  mirrorHoodText?: boolean;
}

export interface VehicleLightingState {
  headlights?: boolean;
  highBeam?: boolean;
  brakeLights?: boolean;
  leftIndicator?: boolean;
  rightIndicator?: boolean;
  hazard?: boolean;
  reverseLights?: boolean;
}

export interface BaseVehicleProps {
  position?: V3;
  rotationY?: number;
  /** Wheel roll in radians. Without it, `distanceMeters / radius` is used. */
  wheelAngle?: number;
  distanceMeters?: number;
  /** Front steering angle, + turns towards the vehicle's left (+X). */
  steer?: number;
  /** Roll about the tyre contact line, + leans towards +X. */
  lean?: number;
  bodyColor?: string;
  accentColor?: string;
  platePrefix?: string;
  plateNumber?: string;
  detail?: VehicleDetailLevel;
  /** 0 clean .. 1 heavy road grime. */
  dustAmount?: number;
  /** 0 dry .. 1 fresh rain. */
  wetness?: number;
  lights?: VehicleLightingState;
  /** Deterministic seconds (frame / fps) for indicators and the beacon. */
  timeSeconds?: number;
  /** 0 parked .. 1 one full sweep and back. */
  wiperPhase?: number;
  showContactShadow?: boolean;
  name?: string;
}

export interface AutoRickshawProps extends BaseVehicleProps {
  curtainState?: 'rolled-up' | 'half-down' | 'rain-closed';
  showFareMeter?: boolean;
}
export interface CommuterScooterProps extends BaseVehicleProps {
  kickstandDeployed?: boolean;
  centerStandDeployed?: boolean;
}
export interface CommuterBikeProps extends BaseVehicleProps {
  wheelStyle?: 'spoke' | 'alloy';
  showSareeGuard?: boolean;
  kickstandDeployed?: boolean;
}
export interface CompactSedanProps extends BaseVehicleProps {
  antennaStyle?: 'short-whip' | 'shark-fin';
  suspensionBounce?: number;
}
export interface AmbulanceProps extends BaseVehicleProps {
  sirenActive?: boolean;
  /** 0 stowed upright inside the doors .. 1 resting on the ground. */
  rampDeployPhase?: number;
  /** 0 closed .. 1 open 105 degrees. */
  rearDoorsOpenPhase?: number;
  signage?: LocalizedSignageConfig;
  showBullBar?: boolean;
  showSideSteps?: boolean;
  interiorDomeOn?: boolean;
  stripeColor?: string;
  spillIntensity?: number;
}

export interface WheelSpec {
  id: string;
  outerRadius: number;
  tireWidth: number;
  rimDiameter: number;
  rimStyle: WheelRimStyle;
  brakeType: BrakeType;
  brakeRadius: number;
  lugCount: number;
  grooves: number;
}
