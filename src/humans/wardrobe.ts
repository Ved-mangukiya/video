import type { Outfit } from './Human';

const BLACK = '#17110e', SOFT_BLACK = '#211915', GREY = '#8d8984', SILVER = '#cbc8c2';

export const WARDROBE = {
  arjunInfant: {
    top: { sleeve: 1.75, hem: 'hip', collar: 'none', ease: 0.014, look: { color: '#d8c9ac', folds: 0.8 } },
    bottom: { length: 'full', fit: 1.15, look: { color: '#8fa3ad', folds: 0.8 } },
    feet: 'bare', hair: { style: 'baby' }, hairColor: SOFT_BLACK, tone: '#b18c6e',
  },
  arjunChild: {
    top: { sleeve: 0.72, hem: 'hip', collar: 'none', ease: 0.013, look: { color: '#b4633f', accent: '#e2d2b4', pattern: 'stripe', folds: 0.9 } },
    bottom: { length: 'knee', fit: 1.15, look: { color: '#3e4b5a', weave: 'denim' } },
    feet: 'sandals', hair: { style: 'school' }, hairColor: BLACK, tone: '#a98365',
  },
  arjunSchool: {
    top: { sleeve: 0.8, hem: 'waist', collar: 'shirt', ease: 0.013, look: { color: '#eceae2', placket: true, folds: 1 } },
    bottom: { length: 'full', fit: 1.05, look: { color: '#2d3a50' } },
    tie: '#6a2430', backpack: '#334a5e', feet: 'shoes', shoeLook: { color: '#121212' }, hair: { style: 'school' }, hairColor: BLACK, tone: '#a47e5f',
  },
  arjunTeen: {
    top: { sleeve: 1.9, hem: 'hip', collar: 'band', ease: 0.017, look: { color: '#5b6b78', weave: 'wool', folds: 1.25 } },
    bottom: { length: 'full', fit: 0.96, look: { color: '#2c3648', weave: 'denim' } },
    headphones: true, feet: 'shoes', trainers: true, shoeLook: { color: '#d8d4ca' }, hair: { style: 'short' }, hairColor: BLACK, tone: '#a17a5c', stubble: 0.12,
  },
  arjunYoung: {
    top: { sleeve: 1.93, hem: 'waist', collar: 'shirt', ease: 0.012, look: { color: '#c3d0da', accent: '#7f97ab', pattern: 'stripe', placket: true, folds: 1 } },
    bottom: { length: 'full', fit: 1, look: { color: '#2b2f36', weave: 'wool', folds: 0.8 } },
    feet: 'shoes', hair: { style: 'short' }, hairColor: BLACK, tone: '#a17a5c', stubble: 0.28,
  },
  arjunFamily: {
    top: { sleeve: 1.9, hem: 'knee', slit: 0.24, collar: 'band', ease: 0.014, flare: 0.05, look: { color: '#5f6b4e', accent: '#c9b27a', pattern: 'border', placket: true } },
    bottom: { length: 'full', fit: 0.98, look: { color: '#e4dcc9' } },
    feet: 'sandals', hair: { style: 'short', moustache: true }, hairColor: SOFT_BLACK, tone: '#9c7658', stubble: 0.35, spectacles: true,
  },
  arjunOld: {
    top: { sleeve: 1.9, hem: 'knee', slit: 0.24, collar: 'band', ease: 0.015, flare: 0.05, look: { color: '#e9e2d2', placket: true } },
    over: { sleeve: -1, hem: 'hip', collar: 'band', ease: 0.026, flare: 0.045, look: { color: '#5b4a3a', weave: 'wool', placket: true, folds: 0.5 } },
    bottom: { length: 'full', fit: 1.05, look: { color: '#ece6d8' } },
    sashes: [{ style: 'shoulder', side: 1, width: 0.145, drop: 0.55, offset: 0.044, look: { color: '#9b7f5c', accent: '#5a2f22', pattern: 'check', weave: 'wool' } }],
    feet: 'sandals', hair: { style: 'receding', moustache: true }, hairColor: SILVER, tone: '#997558', stubble: 0.22, spectacles: true, cane: true,
  },
  mother: {
    top: { sleeve: 0.62, hem: 'waist', collar: 'none', ease: 0.007, look: { color: '#7c2f35', weave: 'silk', folds: 0.5 } },
    wrap: { hem: 'ankle', flare: 0.05, look: { color: '#b5553f', accent: '#c9a052', pattern: 'border', weave: 'silk', pleats: true } },
    sashes: [{ style: 'pallu', width: 0.29, drop: 0.72, offset: 0.036, look: { color: '#b5553f', accent: '#c9a052', weave: 'silk' } }],
    feet: 'sandals', hair: { style: 'bun' }, hairColor: BLACK, tone: '#ad886c', bindi: true,
  },
  wife: {
    top: { sleeve: 1.45, hem: 'knee', slit: 0.24, collar: 'none', ease: 0.012, flare: 0.09, look: { color: '#2f6070', accent: '#d8c08a', pattern: 'print' } },
    bottom: { length: 'full', fit: 0.92, look: { color: '#e6dcc6' } },
    sashes: [{ style: 'shoulder', side: 1, width: 0.16, drop: 0.7, offset: 0.024, look: { color: '#d9c9a4', accent: '#2f6070', weave: 'silk' } }],
    feet: 'sandals', hair: { style: 'braid' }, hairColor: BLACK, tone: '#ad886b', bindi: true,
  },
  daughter: {
    top: { sleeve: 0.55, hem: 'knee', slit: 0.16, collar: 'none', ease: 0.012, flare: 0.16, look: { color: '#c79a3f', accent: '#8a3b2c', pattern: 'print' } },
    bottom: { length: 'full', fit: 0.9, look: { color: '#e9e2d3' } },
    feet: 'sandals', hair: { style: 'ponytail' }, hairColor: BLACK, tone: '#ad886a',
  },
  father: {
    top: { sleeve: 1.35, hem: 'hip', collar: 'shirt', ease: 0.014, look: { color: '#7d8a86', accent: '#46525a', pattern: 'check', placket: true, folds: 1.15 } },
    bottom: { length: 'full', fit: 1.03, look: { color: '#3a3733' } },
    feet: 'shoes', hair: { style: 'short', moustache: true }, hairColor: BLACK, tone: '#916c50', stubble: 0.45, watch: true,
  },
  nurse: {
    top: { sleeve: 0.8, hem: 'thigh', collar: 'vneck', ease: 0.012, flare: 0.008, look: { color: '#5f8f92', folds: 0.9 } },
    bottom: { length: 'full', fit: 1.02, look: { color: '#5a898c' } },
    feet: 'shoes', trainers: true, shoeLook: { color: '#e8e6e0' }, hair: { style: 'bun' }, hairColor: BLACK, tone: '#9c7759', badge: true, watch: true, pocketPen: true,
  },
  doctor: {
    top: { sleeve: 1.93, hem: 'waist', collar: 'shirt', look: { color: '#aebfce', placket: true } },
    jacket: { color: '#e9ebe7', shirt: '#9db2c6', tie: '#3c4a63', button: '#cfd1cc' },
    bottom: { length: 'full', look: { color: '#2f3238', weave: 'wool' } },
    feet: 'shoes', hair: { style: 'receding' }, hairColor: GREY, tone: '#9c785b', spectacles: true, badge: true, stethoscope: true, pocketPen: true, watch: true,
  },
  youth: {
    top: { sleeve: 0.75, hem: 'hip', collar: 'none', ease: 0.013, look: { color: '#4f6a5c', folds: 1 } },
    bottom: { length: 'full', fit: 0.98, look: { color: '#36455a', weave: 'denim' } }, backpack: '#5b4a3c',
    feet: 'shoes', trainers: true, shoeLook: { color: '#cfc8b8', weave: 'denim' }, hair: { style: 'short', seed: 31 }, hairColor: BLACK, tone: '#9c7052', stubble: 0.2, watch: true,
  },
  senior: {
    top: { sleeve: 1.9, hem: 'knee', slit: 0.24, collar: 'band', ease: 0.015, flare: 0.05, look: { color: '#cbb994', placket: true } },
    bottom: { length: 'full', fit: 1.08, look: { color: '#e8e1d0' } },
    sashes: [{ style: 'shoulder', side: -1, width: 0.16, drop: 0.55, offset: 0.03, look: { color: '#6b3a34', accent: '#c7a86c', pattern: 'check', weave: 'wool' } }],
    feet: 'sandals', hair: { style: 'crop', beard: true, moustache: true, seed: 6 }, hairColor: '#b9b5ae', tone: '#80583e', stubble: 0.2,
  },
  chaiElder: {
    top: { sleeve: 1.88, hem: 'knee', slit: 0.24, collar: 'band', flare: 0.05, look: { color: '#8b8f78', placket: true } },
    bottom: { length: 'full', fit: 1.08, look: { color: '#ddd5c4' } },
    feet: 'sandals', hair: { density: 0.5, style: 'receding', moustache: true }, hairColor: GREY, tone: '#846147', stubble: 0.3,
  },
  chaiFriend: {
    top: { sleeve: 0.85, hem: 'hip', collar: 'shirt', ease: 0.015, look: { color: '#d9cfb8', accent: '#93765a', pattern: 'check', placket: true } },
    bottom: { length: 'full', fit: 1.08, look: { color: '#3b4554' } },
    feet: 'sandals', hair: { density: 0.5, style: 'crop', moustache: true }, hairColor: SOFT_BLACK, tone: '#7c5a42', stubble: 0.4,
  },
  walkerWest: {
    top: { sleeve: 1.4, hem: 'hip', collar: 'shirt', look: { color: '#49627a', placket: true, folds: 1.1 } },
    bottom: { length: 'full', look: { color: '#57504a' } }, satchel: '#5a3820',
    feet: 'shoes', hair: { density: 0.5, style: 'short', beard: true, moustache: true }, hairColor: BLACK, tone: '#906a4e',
  },
  autoPassenger: {
    top: { sleeve: 0.62, hem: 'waist', collar: 'none', ease: 0.007, look: { color: '#3f5a46', folds: 0.5 } },
    wrap: { hem: 'ankle', flare: 0.05, look: { color: '#c9a35a', accent: '#3f5a46', pattern: 'border', pleats: true } },
    sashes: [{ style: 'pallu', width: 0.29, drop: 0.72, offset: 0.036, look: { color: '#c9a35a', accent: '#3f5a46' } }],
    feet: 'sandals', hair: { density: 0.5, style: 'bun' }, hairColor: SOFT_BLACK, tone: '#916d51', bindi: true,
  },
  walkerEast: {
    top: { sleeve: 1.5, hem: 'knee', slit: 0.24, collar: 'none', flare: 0.09, look: { color: '#a8475a', accent: '#ead9b8', pattern: 'print' } },
    bottom: { length: 'full', fit: 0.9, look: { color: '#ece3d0' } },
    sashes: [{ style: 'shoulder', side: -1, width: 0.15, drop: 0.7, offset: 0.024, look: { color: '#ecdcb9', accent: '#a8475a' } }],
    feet: 'sandals', hair: { density: 0.5, style: 'braid' }, hairColor: BLACK, tone: '#a68164',
  },
} satisfies Record<string, Outfit>;
