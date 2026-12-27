/**
 * PROJECT: A LIFE IN MOTION — Shared World Constants & Continuity Bible
 * Real-world metric scale: 1 Three.js unit = 1.0 meter (+Y up, -Z forward).
 * All eight life stages share these lighting, grading, and geography constants.
 */

export type LifeStageId =
  | '01-birth-hospital'
  | '02-infancy-home'
  | '03-early-childhood'
  | '04-school-years'
  | '05-adolescence'
  | '06-young-adulthood'
  | '07-family-life'
  | '08-old-age';

export type LightingMood =
  | 'morning'
  | 'afternoon'
  | 'golden-hour'
  | 'overcast-rain'
  | 'indoor-daylight'
  | 'hospital-corridor';

export interface LightingPreset {
  id: LightingMood;
  bgHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  bounceColor: string;
  bounceIntensity: number;
  exposure: number;
}

/**
 * Restrained Oppenheimer-inspired natural color grading presets.
 * Zero neon, zero cyan/purple washes, zero excessive bloom.
 */
export const LIGHTING_PRESETS: Record<LightingMood, LightingPreset> = {
  morning: {
    id: 'morning',
    bgHex: '#DCE2E4',
    fogHex: '#DCE2E4',
    fogNear: 28,
    fogFar: 135,
    hemiSky: '#CADAE8',
    hemiGround: '#8B8071',
    hemiIntensity: 0.92,
    sunPosition: [-22, 16, 14],
    sunColor: '#FFF3DC',
    sunIntensity: 2.75,
    bounceColor: '#DCE2E8',
    bounceIntensity: 0.5,
    exposure: 1.02,
  },
  afternoon: {
    id: 'afternoon',
    bgHex: '#DDD0BA',
    fogHex: '#DDD0BA',
    fogNear: 30,
    fogFar: 140,
    hemiSky: '#C6D5E4',
    hemiGround: '#8C7C68',
    hemiIntensity: 0.92,
    sunPosition: [24, 15, 10],
    sunColor: '#FFF0D4',
    sunIntensity: 3.05,
    bounceColor: '#D2DCE6',
    bounceIntensity: 0.55,
    exposure: 1.0,
  },
  'golden-hour': {
    id: 'golden-hour',
    bgHex: '#D8C2A2',
    fogHex: '#D8C2A2',
    fogNear: 22,
    fogFar: 115,
    hemiSky: '#B8C4D4',
    hemiGround: '#8A7358',
    hemiIntensity: 0.85,
    sunPosition: [26, 9, 8],
    sunColor: '#FFE1B0',
    sunIntensity: 3.1,
    bounceColor: '#D8C7B0',
    bounceIntensity: 0.52,
    exposure: 0.98,
  },
  'overcast-rain': {
    id: 'overcast-rain',
    bgHex: '#9BA3A8',
    fogHex: '#9BA3A8',
    fogNear: 20,
    fogFar: 105,
    hemiSky: '#AEB6BC',
    hemiGround: '#606264',
    hemiIntensity: 1.15,
    sunPosition: [12, 24, 10],
    sunColor: '#D8E0E6',
    sunIntensity: 1.4,
    bounceColor: '#9DA5AA',
    bounceIntensity: 0.45,
    exposure: 1.02,
  },
  'indoor-daylight': {
    id: 'indoor-daylight',
    bgHex: '#C9C0B0',
    fogHex: '#C9C0B0',
    fogNear: 18,
    fogFar: 65,
    hemiSky: '#CED6DC',
    hemiGround: '#7C7062',
    hemiIntensity: 0.88,
    sunPosition: [14, 10, 12],
    sunColor: '#FFF1D6',
    sunIntensity: 2.3,
    bounceColor: '#E0D6C6',
    bounceIntensity: 0.62,
    exposure: 1.05,
  },
  'hospital-corridor': {
    id: 'hospital-corridor',
    bgHex: '#CBD1CF',
    fogHex: '#CBD1CF',
    fogNear: 16,
    fogFar: 55,
    hemiSky: '#D6DFDD',
    hemiGround: '#7B807D',
    hemiIntensity: 0.82,
    sunPosition: [16, 14, 18],
    sunColor: '#EDF2F0',
    sunIntensity: 1.9,
    bounceColor: '#D5DCD9',
    bounceIntensity: 0.55,
    exposure: 1.04,
  },
};

export interface LifeStageMeta {
  id: LifeStageId;
  stageNumber: number;
  title: string;
  ageRange: string;
  location: string;
  mood: LightingMood;
  lensMm: number;
  durationSec: number;
}

export const LIFE_STAGES: LifeStageMeta[] = [
  { id: '01-birth-hospital', stageNumber: 1, title: 'Birth', ageRange: '0 Days', location: 'Tapi Memorial Hospital, Surat', mood: 'hospital-corridor', lensMm: 35, durationSec: 12 },
  { id: '02-infancy-home', stageNumber: 2, title: 'Infancy', ageRange: '0–1 Yr', location: 'First Family Home, Athwalines', mood: 'morning', lensMm: 40, durationSec: 8 },
  { id: '03-early-childhood', stageNumber: 3, title: 'Early Childhood', ageRange: '3–6 Yrs', location: 'Home Courtyard & Street, Surat', mood: 'morning', lensMm: 35, durationSec: 8 },
  { id: '04-school-years', stageNumber: 4, title: 'School Years', ageRange: '10–12 Yrs', location: 'Surat Public Classroom', mood: 'indoor-daylight', lensMm: 40, durationSec: 8 },
  { id: '05-adolescence', stageNumber: 5, title: 'Adolescence', ageRange: '16–17 Yrs', location: 'Study Room, Ghod Dod Rd', mood: 'afternoon', lensMm: 42, durationSec: 8 },
  { id: '06-young-adulthood', stageNumber: 6, title: 'Young Adulthood', ageRange: '24–26 Yrs', location: 'Architectural Studio, Surat', mood: 'afternoon', lensMm: 45, durationSec: 8 },
  { id: '07-family-life', stageNumber: 7, title: 'Family Life', ageRange: '42–45 Yrs', location: 'Family Living Room & Balcony', mood: 'golden-hour', lensMm: 38, durationSec: 8 },
  { id: '08-old-age', stageNumber: 8, title: 'Old Age', ageRange: '74–78 Yrs', location: 'Lived-In Family Home, Evening', mood: 'golden-hour', lensMm: 50, durationSec: 10 },
];

/** Converts 35mm full-frame focal length (mm) to vertical FOV degrees for 16:9 / 9:16. */
export function lensMmToFovDeg(lensMm: number, isPortrait = false): number {
  const sensorHeightMm = isPortrait ? 36 : 24;
  return (2 * Math.atan(sensorHeightMm / (2 * lensMm)) * 180) / Math.PI;
}

/** Shared metric road & footpath constants for Surat world continuity. */
export const SURAT_STREET_METRICS = {
  roadWidthM: 9.2,
  footpathWidthM: 4.0,
  curbHeightM: 0.16,
  medianWidthM: 0.42,
  buildingLineXM: 8.6,
  standardFloorHeightM: 3.25,
} as const;
