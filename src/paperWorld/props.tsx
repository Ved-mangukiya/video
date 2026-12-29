import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { box, Heap, rnd, rod, sheet, turned, type HeapMat, type HeapMeshes } from '../surat/streetKit';
import { surface, weathered } from '../world/surfaces';
import type { PaperForm, PaperLocale } from './forms';
import { blankSheet, docketTexture, signaturePath, stickerTexture } from './paperStock';
import { usePaperForms } from './formsContext';
import { lerp, penStroke, smooth, span, type RibbonPose, type StampPose, type V3 } from './motion';
import { handled, PaperSheet } from './PaperSheet';

const store = new Map<string, THREE.Material>();
const once = <M extends THREE.Material>(key: string, make: () => M): M => { let m = store.get(key); if (!m) { m = make(); store.set(key, m); } return m as M; };

/** Office relatives of the street materials: `inside` is glass, `leaf` green lacquer, `cloth` cotton. */
export const officeMaterial = (kind: HeapMat) => once(`o${kind}`, (): THREE.Material => {
  const base = { vertexColors: true, color: '#ffffff' };
  switch (kind) {
    case 'metal': return weathered(new THREE.MeshStandardMaterial({ ...base, metalness: 1, roughness: 0.3 }), { stain: 0.3, scale: 14, dry: true });
    case 'gloss': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.18 });
    case 'cloth': return weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.95, side: THREE.DoubleSide }), { stain: 0.25, scale: 9, dry: true });
    case 'inside': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.05, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
    case 'lamp': return new THREE.MeshBasicMaterial({ ...base });
    case 'leaf': return weathered(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35 }), { stain: 0.35, scale: 3, dry: true });
    case 'wood': return weathered(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.55, clearcoat: 0.2 }), { stain: 0.5, scale: 7, dry: true });
    default: return weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.82 }), { stain: 0.25, scale: 2.4, dry: true });
  }
});
export const HeapView: React.FC<{ meshes: HeapMeshes; shadow?: boolean }> = ({ meshes, shadow = true }) => <>{(Object.entries(meshes) as Array<[HeapMat, THREE.BufferGeometry]>).map(([k, g]) => <mesh key={k} geometry={g} material={officeMaterial(k)} castShadow={shadow && k !== 'lamp' && k !== 'inside'} receiveShadow={k !== 'lamp'} renderOrder={k === 'inside' ? 3 : 0} />)}</>;
/** Builds a heap once and shows it. */
export const Built: React.FC<{ build: (h: Heap) => void; shadow?: boolean }> = ({ build, shadow }) => {
  const meshes = useMemo(() => { const h = new Heap(); build(h); return h.build(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => Object.values(meshes).forEach((g) => g.dispose()), [meshes]);
  return <HeapView meshes={meshes} shadow={shadow} />;
};
const soft = (w: number, h: number, d: number, p: V3, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)).translate(...p);
const BRASS = '#b98d45', TEAK = '#7a4a26';

/** Polished teak with a real grain, for the pieces the camera comes close to. */
export const handleWood = () => once('handle', () => new THREE.MeshPhysicalMaterial({ ...surface('teak', [0.35, 0.35], 0.4, 512), color: '#d8a070', roughness: 0.8, clearcoat: 0.75, clearcoatRoughness: 0.16, normalScale: new THREE.Vector2(0.25, 0.25) }));

/** Rubber stamp, die face down at y = 0. Height about 9.5 cm. */
export const RubberStamp: React.FC<{ squash?: number; ink?: string; r?: number }> = ({ squash = 0, ink = '#2c1762', r = 0.019 }) => {
  const handle = useMemo(() => new THREE.LatheGeometry(([[0, 0.094], [0.007, 0.0935], [0.0125, 0.09], [0.0152, 0.083], [0.0148, 0.076], [0.0112, 0.067], [0.0082, 0.057], [0.0074, 0.047], [0.0088, 0.038], [0.0118, 0.032], [0.0122, 0.0305]] as const).map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40), []);
  const foot = useMemo(() => new THREE.LatheGeometry(([[0.0128, 0.0215], [r * 0.9, 0.0205], [r * 1.05, 0.0185], [r * 1.09, 0.015], [r * 1.06, 0.0085], [r * 1.0, 0.0075], [0, 0.0075]] as const).map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 48), [r]);
  return (
    <group>
      {/* The wood follows the rubber down as it is pressed flat. */}
      <group position={[0, -0.0023 * squash, 0]}><mesh geometry={handle} material={handleWood()} castShadow receiveShadow /><mesh geometry={foot} material={handleWood()} castShadow receiveShadow />
      <Built build={(h) => { // Brass ferrule with two beads, then the ribbed rubber.
        h.add('metal', BRASS, turned([[0.0126, 0.0205], [0.0136, 0.0212], [0.0128, 0.0222], [0.0126, 0.0292], [0.0136, 0.0302], [0.0129, 0.0315], [0.0118, 0.0318]], 40));
      }} /></group>
      <group scale={[1 + 0.03 * squash, 1 - 0.3 * squash, 1 + 0.03 * squash]}><Built build={(h) => {
        h.add('matte', '#7d2a22', turned([[r * 0.99, 0.0008], ...Array.from({ length: 5 }, (_, i): Array<[number, number]> => [[r * 0.955, 0.0014 + i * 0.0012], [r * 1.0, 0.002 + i * 0.0012]]).flat(), [r * 0.98, 0.0076]], 48)); h.add('gloss', ink, new THREE.CylinderGeometry(r * 0.985, r * 0.97, 0.0008, 48).translate(0, 0.0004, 0));
      }} /></group>
    </group>
  );
};

/** Moves the stamp through its blow over a mark lying in the plane y = 0. */
export const StrikingStamp: React.FC<{ pose: StampPose; ink?: string; yaw?: number; r?: number }> = ({ pose, ink, yaw = 0, r }) => (
  <group position={[pose.x, pose.y, pose.x * 0.3]} rotation={[pose.tilt * 0.35, yaw, -pose.tilt]}><RubberStamp squash={pose.squash} ink={ink} r={r} /></group>
);

/** Tin ink pad with its lid thrown back. */
export const inkPad = (h: Heap, ink = '#1b1433') => {
  h.add('gloss', '#2d3a36', soft(0.092, 0.011, 0.064, [0, 0.0055, 0], 0.003)).add('cloth', ink, soft(0.082, 0.004, 0.054, [0, 0.0115, 0], 0.0018));
  h.place([0, 0.011, -0.033], 0, () => { h.add('gloss', '#2d3a36', soft(0.094, 0.066, 0.006, [0, 0.032, -0.009], 0.003).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.35))).add('metal', '#9b927e', soft(0.082, 0.052, 0.001, [0, 0.032, -0.0055], 0.0004).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.35)), rod([-0.04, 0, 0], [0.04, 0, 0], 0.0018, 10)); });
};

/** Fountain pen with its nib at the origin, pointing down, body rising along +Y. */
export const FountainPen: React.FC = () => <Built build={(h) => {
  // Nib: curved gold leaf with a slit and a breather hole, over a black feed.
  const face = (y: number) => 0.0034 * Math.pow(Math.min(1, ((y - 0.0002) / 0.021) * 1.25), 0.72) * 0.8 - 0.0006;
  h.add('gloss', '#c08f3c', sheet(8, 14, (u, v) => { const y = 0.0002 + v * 0.021, w = 0.0034 * Math.pow(Math.min(1, v * 1.25), 0.72), a = (u - 0.5) * 2.4; return [Math.sin(a) * w, y, Math.cos(a) * w * 0.8 - 0.0006]; }), sheet(8, 14, (u, v) => { const y = 0.0002 + v * 0.021, w = 0.0032 * Math.pow(Math.min(1, v * 1.25), 0.72), a = (0.5 - u) * 2.4; return [Math.sin(a) * w, y, Math.cos(a) * w * 0.8 - 0.0008]; }));
  h.add('matte', '#141210', sheet(1, 12, (u, v) => { const y = 0.0125 - v * 0.0118; return [(u - 0.5) * 0.00024, y, face(y) + 0.00006]; }), new THREE.CylinderGeometry(0.0006, 0.0006, 0.0003, 12).rotateX(Math.PI / 2).translate(0, 0.0128, face(0.0128))).add('gloss', '#151310', rod([0, 0.004, -0.0008], [0, 0.022, -0.0003], 0.0008, 10, 0.0026));
  h.add('gloss', '#171412', turned([[0.0036, 0.019], [0.0046, 0.021], [0.0044, 0.034], [0.005, 0.042]], 28)).add('gloss', '#5a1a1c', turned([[0.0058, 0.044], [0.0064, 0.06], [0.0065, 0.1], [0.0058, 0.126], [0.0042, 0.134], [0, 0.136]], 32));
  h.add('metal', '#caa04c', turned([[0.0052, 0.0415], [0.006, 0.042], [0.006, 0.0445], [0.0056, 0.045]], 32), turned([[0.0061, 0.1255], [0.0065, 0.126], [0.0062, 0.128], [0.0056, 0.1285]], 32));
}} />;
export const penCap = (h: Heap) => { h.add('gloss', '#5a1a1c', turned([[0.0066, 0], [0.0071, 0.001], [0.0071, 0.05], [0.006, 0.058], [0, 0.0595]], 28)).add('metal', '#caa04c', turned([[0.0072, 0.004], [0.0075, 0.0045], [0.0075, 0.009], [0.0072, 0.0095]], 28), box(0.0022, 0.036, 0.0012, [0, 0.037, 0.0088]), box(0.0022, 0.003, 0.003, [0, 0.0535, 0.0076]), new THREE.SphereGeometry(0.0017, 10, 8).translate(0, 0.02, 0.0086)); };

export type StrokePoint = readonly [number, number, number];
/** A signature laid out on a sheet, in metres. */
export const signatureOn = (seed: number, w: number, hgt: number): StrokePoint[] => signaturePath(seed).map(([x, y, k]) => [x * w - w / 2, y * hgt, k] as const);
/** How far ink stands off the sheet, clear of its small waves. */
export const INK_LIFT = 0.0014;
/** The part of a pen line written so far, in the XY plane, with the pen at its end. Wet near the nib, dry behind it. */
export const PenLine: React.FC<{ points: readonly StrokePoint[]; progress: number; width?: number; pen?: boolean; color?: string; /** Lays the ink on a bent sheet: where a point of the flat sheet has gone. */ bend?: (x: number, y: number) => V3 }> = ({ points, progress, width = 0.0011, pen = true, color = '#1a2a63', bend }) => {
  const { count, tip, down } = penStroke(progress, points);
  const g = useMemo(() => {
    const line = [...points.slice(0, count), tip as unknown as StrokePoint], pos: number[] = [], idx: number[] = [], nor: number[] = [];
    line.forEach((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = (width * (0.35 + 0.65 * p[2])) / 2; pos.push(p[0] - (dy / l) * k, p[1] + (dx / l) * k, 0, p[0] + (dy / l) * k, p[1] - (dx / l) * k, 0); nor.push(-(dy / l) * 0.5, (dx / l) * 0.5, 0.86, (dy / l) * 0.5, -(dx / l) * 0.5, 0.86); if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1); } });
    if (bend) for (let i = 0; i < pos.length; i += 3) {
      const e = 0.0004, o = new THREE.Vector3(...bend(pos[i], pos[i + 1])), n = new THREE.Vector3(...bend(pos[i] + e, pos[i + 1])).sub(o).cross(new THREE.Vector3(...bend(pos[i], pos[i + 1] + e)).sub(o)).normalize();
      n.toArray(nor, i); o.addScaledVector(n, INK_LIFT).toArray(pos, i);
    }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setIndex(idx); return q;
  }, [points, count, tip[0], tip[1], bend]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => g.dispose(), [g]);
  const lift = down ? 0 : 0.012;
  return (
    <group>
      {progress > 0 && <mesh geometry={g} renderOrder={2}><meshPhysicalMaterial color={color} roughness={0.22} clearcoat={0.7} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} /></mesh>}
      {pen && <group position={[tip[0], tip[1], tip[2] * 0 + 0.0003 + lift]} rotation={[1.02 + 0.03 * Math.sin(tip[0] * 400), 0, -0.62 + 0.05 * Math.sin(tip[1] * 500)]}><FountainPen /></group>}
    </group>
  );
};

/** Steel wire clip, 32 mm. Lies in the plane y = 0. */
export const paperclip = (h: Heap, color = '#a7a9a6') => {
  const pts: Array<[number, number]> = [[-0.0035, 0.008], [-0.0035, -0.012]]; const arc = (cx: number, cy: number, r: number, a: number, b: number) => { for (let i = 0; i <= 8; i++) { const t = a + ((b - a) * i) / 8; pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } };
  arc(0, -0.013, 0.0035, Math.PI, 2 * Math.PI); pts.push([0.0035, 0.012]); arc(-0.0008, 0.012, 0.0043, 0, Math.PI); pts.push([-0.0051, -0.008]);
  h.add('metal', color, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, 0.0008, y)), false, 'catmullrom', 0.2), 70, 0.00045, 6));
};
export const bulldogClip = (h: Heap, w = 0.045) => {
  h.add('gloss', '#23221f', sheet(2, 10, (u, v) => { const a = -0.9 + v * 5.0; return [(u - 0.5) * w, 0.007 + Math.cos(a) * 0.007, Math.sin(a) * 0.009]; }), sheet(2, 10, (u, v) => { const a = -0.9 + v * 5.0; return [(0.5 - u) * w, 0.007 + Math.cos(a) * 0.0066, Math.sin(a) * 0.0086]; }));
  for (const s of [-1, 1]) h.add('metal', '#b9b7b0', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(([[-0.011, 0], [-0.0085, 0.022], [0, 0.029], [0.0085, 0.022], [0.011, 0]] as const).map(([x, z]) => new THREE.Vector3(x, 0.0065 + s * (0.006 + z * 0.12), 0.008 + z))), 24, 0.0009, 6));
};
/** Desk stapler with rust at its edges. */
export const stapler = (h: Heap) => {
  h.add('gloss', '#3d4f55', soft(0.03, 0.006, 0.13, [0, 0.003, 0], 0.0025), soft(0.027, 0.016, 0.118, [0, 0.033, 0.002], 0.007).applyMatrix4(new THREE.Matrix4().makeRotationX(0.07))).add('metal', '#8a7864', soft(0.02, 0.011, 0.116, [0, 0.0215, 0.002], 0.002).applyMatrix4(new THREE.Matrix4().makeRotationX(0.07)), soft(0.018, 0.0015, 0.018, [0, 0.0066, 0.052], 0.0005), rod([-0.0155, 0.02, -0.052], [0.0155, 0.02, -0.052], 0.004, 12));
  h.add('gloss', '#3d4f55', soft(0.026, 0.024, 0.018, [0, 0.014, -0.055], 0.004)).add('matte', '#6d3a1e', soft(0.0305, 0.002, 0.012, [0, 0.0045, 0.06], 0.0006), soft(0.0275, 0.004, 0.006, [0, 0.032, 0.0625], 0.001));
};
/** Counter bell: stepped base, polished dome, striker. */
export const brassBell = (h: Heap) => { h.add('gloss', '#1f1c19', turned([[0.041, 0], [0.043, 0.002], [0.042, 0.008], [0.036, 0.011], [0.01, 0.012]], 40)).add('metal', '#c39a4c', turned([[0.0365, 0.0135], [0.0378, 0.0145], [0.0368, 0.021], [0.032, 0.031], [0.0225, 0.0385], [0.011, 0.0425], [0.004, 0.0435]], 48), turned([[0.0035, 0.043], [0.0032, 0.05], [0.0066, 0.0515], [0.0068, 0.054], [0.004, 0.0558], [0, 0.056]], 28)); };
/** Ribbed cutting glass of chai, two thirds full. */
export const chaiGlass = (h: Heap) => {
  const rib = (r: (v: number) => number, y0: number, y1: number, inside: boolean) => sheet(60, 8, (u, v) => { const a = (inside ? -u : u) * Math.PI * 2, q = r(v) * (1 + (inside ? 0 : 0.03 * Math.abs(Math.sin(a * 6)) * (v > 0.25 ? 1 : 0.2))); return [Math.cos(a) * q, lerp(y1, y0, v), Math.sin(a) * q]; });
  h.add('inside', '#dfe9e4', rib((v) => lerp(0.031, 0.0225, v), 0, 0.082, false), rib((v) => lerp(0.0295, 0.02, v), 0.006, 0.082, true), turned([[0.0312, 0.081], [0.0308, 0.0828], [0.0295, 0.081]], 40)).add('gloss', '#a3663a', turned([[0.0005, 0.006], [0.0198, 0.006], [0.0262, 0.056], [0.0258, 0.0572], [0, 0.0566]], 40)).add('matte', '#c79468', new THREE.TorusGeometry(0.0252, 0.0008, 6, 40).rotateX(Math.PI / 2).translate(0, 0.0573, 0));
};
/** Dry seal press mark: raised rings in the paper itself. */
export const embossed = (h: Heap, r = 0.019, color = '#e4d7b6') => { for (const q of [1, 0.86, 0.6]) h.add('matte', color, new THREE.TorusGeometry(r * q, 0.0006, 6, 56).rotateX(Math.PI / 2)); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; h.add('matte', color, new THREE.TorusGeometry(r * 0.17, 0.0005, 5, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.3, 0, Math.sin(a) * r * 0.3)); } for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; h.add('matte', color, rod([Math.cos(a) * r * 0.66, 0, Math.sin(a) * r * 0.66], [Math.cos(a) * r * 0.8, 0, Math.sin(a) * r * 0.8], 0.0005, 5)); } };
/** Red wax with a pressed pattern. */
export const waxSeal = (h: Heap, r = 0.014) => { h.add('gloss', '#7c1c18', sheet(48, 8, (u, v) => { const a = -u * 6.2832, rim = 1 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7), q = r * rim * v; return [Math.cos(a) * q, 0.0038 * Math.sqrt(Math.max(0, 1 - v ** 6)) - (v < 0.66 ? 0.0011 : 0) + 0.0002, Math.sin(a) * q]; }), new THREE.TorusGeometry(r * 0.45, 0.0004, 5, 4).rotateX(Math.PI / 2).translate(0, 0.0028, 0), new THREE.TorusGeometry(r * 0.25, 0.0004, 5, 4).rotateX(Math.PI / 2).rotateY(0.785).translate(0, 0.0028, 0)); };

/** Banker's lamp: brass foot and stem, green glass trough. The light itself comes from the set. Height 0.36 m. */
export const BankerLamp: React.FC<{ on?: number }> = ({ on = 1 }) => {
  const shade = useMemo(() => {
    const arc = (r: number, flip: boolean) => sheet(20, 18, (u, v) => { const a = (v - 0.5) * 2.7, end = Math.pow(Math.abs(u - 0.5) * 2, 10) * 0.012, q = r - end; return [(flip ? 0.5 - u : u - 0.5) * 0.25, 0.315 + Math.cos(a) * q * 0.72, Math.sin(a) * q]; });
    return { out: arc(0.066, false), in: arc(0.0635, true) };
  }, []);
  return (
    <group name="BankerLamp">
      <mesh geometry={shade.out} castShadow={false}><meshPhysicalMaterial color="#0c4a30" roughness={0.12} clearcoat={1} emissive="#1c8a50" emissiveIntensity={0.55 * on} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={shade.in}><meshStandardMaterial color="#f2ead6" roughness={0.6} emissive="#ffc27a" emissiveIntensity={1.5 * on} side={THREE.FrontSide} /></mesh>
      <mesh position={[0, 0.325, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.013, 0.08, 8, 20]} /><meshBasicMaterial color={new THREE.Color('#ffd9a0').multiplyScalar(1.6 * on + 0.1)} /></mesh>
      <Built build={(h) => {
        h.add('metal', BRASS, turned([[0.079, 0], [0.081, 0.004], [0.078, 0.01], [0.055, 0.016], [0.03, 0.021], [0.016, 0.03], [0.0085, 0.05], [0.008, 0.09], [0.0125, 0.1], [0.008, 0.11], [0.007, 0.25], [0.01, 0.262], [0, 0.266]], 48));
        for (const s of [-1, 1]) h.add('metal', BRASS, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.255, 0], [s * 0.05, 0.262, 0], [s * 0.115, 0.27, 0], [s * 0.129, 0.3, 0], [s * 0.127, 0.322, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 26, 0.0036, 8), turned([[0, -0.007], [0.007, -0.003], [0.007, 0.003], [0, 0.007]], 16).rotateZ(Math.PI / 2).translate(s * 0.131, 0.322, 0));
        for (let i = 0; i < 16; i++) h.add('metal', '#d8b064', new THREE.SphereGeometry(0.0016, 6, 5).translate(0.045, 0.262 - i * 0.0042, 0));
      }} />
    </group>
  );
};

const flat = (key: string, map: THREE.Texture, rough = 0.9, transparent = false) => once(`flat${key}${map.uuid}`, () => new THREE.MeshStandardMaterial({ map, roughness: rough, transparent, alphaTest: transparent ? 0.4 : 0 }));
const COTTON = () => once('ribbon', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#9c1f22', roughness: 0.88, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { // Twill of a cotton tape and its selvedge.
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vTape;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vTape = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vTape;').replace('#include <color_fragment>', '#include <color_fragment>\n { float k = 1.0 - smoothstep( 0.2, 1.2, fwidth( vTape.y * 4200.0 ) ); diffuseColor.rgb *= 0.92 + 0.2 * k * sin( vTape.y * 4200.0 + vTape.x * 40.0 ) - 0.22 * smoothstep( 0.36, 0.48, abs( vTape.x - 0.5 ) ); }');
  };
  m.customProgramCacheKey = () => 'cotton-tape'; return m;
});
/** Tape of constant width along a path; `up` is the side it shows. */
const tape = (path: (t: number) => V3, up: (t: number) => V3, width: number, n = 40) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let run = 0; const at = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...path(i / n)));
  at.forEach((p, i) => { const d = at[Math.min(n, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize(), side = d.cross(new THREE.Vector3(...up(i / n))).normalize().multiplyScalar(width / 2); if (i) run += p.distanceTo(at[i - 1]); pos.push(...p.clone().add(side).toArray(), ...p.clone().sub(side).toArray()); uv.push(0, run, 1, run); if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
/** Red cotton ribbon across a folder of half width `half`, in the XY plane, bow at the origin. */
export const Ribbon: React.FC<{ pose: RibbonPose; half: number; width?: number; size?: number; /** Free ends hang from here instead of the edge (a folder opening away). */ stay?: number }> = ({ pose, half, width = 0.011, size = 0.034, stay = 0 }) => {
  const g = useMemo(() => {
    const { loop, tail, slide, knot } = pose, out: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      // The band: taut to the knot, then it lets go, buckles and slips back towards the edge.
      const reach = half * (1 - (1 - stay) * 0.86 * slide), free = slide * 0.02 + 0.5 * (1 - knot) * 0.012;
      out.push(tape((t) => { const x = half - reach * t; return [s * x, -0.05 * slide * t * t * (s > 0 ? 1 : 0.7) + 0.006 * slide * Math.sin(t * 9), 0.0009 + free * Math.sin(Math.min(1, t * 1.05) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 7 + s)) + 0.0016 * t * knot]; }, (t) => [0.5 * slide * Math.sin(t * 8), 0.3 * slide * Math.cos(t * 6), 1], width, 46));
      if (loop > 0.02) out.push(tape((t) => { const a = t * Math.PI * 2, L = size * loop, q = 0.5 - 0.5 * Math.cos(a); return [s * (0.003 + L * q), s * 0.1 * L * q + 0.36 * L * Math.sin(a) * Math.pow(q, 0.6) - 0.16 * L * q, 0.0045 + 0.012 * loop * Math.sin(q * Math.PI * 0.5) + 0.005 * Math.sin(a) * loop]; }, (t) => [0.25 * s * Math.sin(t * 6.28), Math.sin(t * 6.28) > 0 ? 0.9 : -0.9, 0.85], width, 46));
      if (knot > 0.02 || loop > 0.02) out.push(tape((t) => { const L = size * 1.25 * tail * (0.4 + 0.6 * knot); return [s * (0.002 + t * L * 0.5) + 0.004 * Math.sin(t * 5 + s), -t * L * (0.86 + 0.1 * s), 0.0045 * (1 - t) + 0.0012 + 0.0035 * Math.abs(Math.sin(t * 5.5 + s))]; }, (t) => [0.25 * Math.sin(t * 6 + s), 0.2, 1], width, 30));
    }
    return out;
  }, [pose.loop, pose.tail, pose.slide, pose.knot, half, width, size, stay]);
  useLayoutEffect(() => () => g.forEach((q) => q.dispose()), [g]);
  return <group name="Ribbon">{g.map((q, i) => <mesh key={i} geometry={q} material={COTTON()} castShadow receiveShadow />)}{pose.knot > 0.05 && <mesh material={COTTON()} position={[0, 0, 0.0055]} scale={[1, 1.12, 0.62 * pose.knot + 0.1]} castShadow><sphereGeometry args={[0.0074, 18, 14]} /></mesh>}</group>;
};
const eyelet = (h: Heap, x: number, y: number, z: number) => h.add('metal', BRASS, new THREE.TorusGeometry(0.0043, 0.0014, 10, 26).translate(x, y, z)).add('matte', '#1a120a', new THREE.CircleGeometry(0.0033, 18).translate(x, y, z + 0.0002));

export const DOCKET: [number, number] = [0.25, 0.355];
/** One card board of a docket: lies in XY, face to +Z, hinge along its left edge at x = 0. */
export const DocketBoard: React.FC<{ map: THREE.Texture; size?: [number, number]; /** Part of the picture on this board, for a cover in two halves. */ part?: [number, number]; mirror?: boolean; eyeletX?: number[]; thick?: number }> = ({ map, size = DOCKET, part = [0, 1], mirror = false, eyeletX = [], thick = 0.0016 }) => {
  const [w, h] = size, s = mirror ? -1 : 1, half = part[1] - part[0] < 1; // On half a cover the picture reaches the opening, so a closed label reads whole.
  const face = useMemo(() => { const g = new THREE.PlaneGeometry(w - (half ? 0.0006 : 0.0012), h - 0.0012), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setX(i, lerp(part[0], part[1], uv.getX(i))); return g; }, [w, h, part[0], part[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = blankSheet('buff', [0.2, 0.3], 5);
  return (
    <group position={[(s * w) / 2, 0, 0]}>
      <Built build={(q) => { q.add('matte', '#9a7142', soft(w, h, thick, [0, 0, 0], 0.0007)); for (const x of eyeletX) eyelet(q, x, 0, thick / 2 + 0.0005); }} />
      <mesh geometry={face} position={[half ? s * 0.0003 : 0, 0, thick / 2 + 0.00012]} material={flat('docket', map, 0.88)} receiveShadow />
      <mesh position={[0, 0, -thick / 2 - 0.00012]} rotation={[0, Math.PI, 0]} material={flat('inner', back.map, 0.92)} receiveShadow><planeGeometry args={[w - 0.0012, h - 0.0012]} /></mesh>
    </group>
  );
};
/** Closed or open khaki docket lying on a desk (plane XZ, top towards -Z) with its papers inside. `open` in radians. */
export const DocketFolder: React.FC<{ form: PaperForm; locale: PaperLocale; open?: number; ribbon?: RibbonPose; papers?: number; children?: React.ReactNode }> = ({ form, locale, open = 0, ribbon, papers = 7, children }) => {
  const [w, h] = DOCKET, file = usePaperForms(), map = docketTexture(form, locale, DOCKET, true, file), plainMap = docketTexture(form, locale, DOCKET, false, file), pile = 0.0011 * papers;
  const spine = useMemo(() => sheet(8, 1, (u, v) => { const a = u * Math.PI; return [-0.0004 - Math.sin(a) * 0.004, (0.5 - v) * h * 0.998, lerp(0, pile + 0.0025, 0.5 - 0.5 * Math.cos(a))]; }), [h, pile]);
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[-w / 2, 0.001, 0]}>
      <DocketBoard map={plainMap} />
      {open < 1.6 && <mesh geometry={spine} castShadow receiveShadow><meshStandardMaterial color="#7a5227" roughness={0.9} side={THREE.DoubleSide} /></mesh>}
      <Built build={(q) => { for (let i = 0; i < papers; i++) q.add('matte', ['#d9c9a0', '#e5dabd', '#cfc29b', '#c9d0c6'][i % 4], box(0.206 + 0.008 * rnd(i, 1), 0.3 + 0.012 * rnd(i, 2), 0.0008, [w / 2 + 0.006 * (rnd(i, 3) - 0.5), 0.008 * (rnd(i, 4) - 0.5), 0.0014 + i * 0.0011], [0, 0, 0.03 * (rnd(i, 5) - 0.5)])); }} />
      <group position={[w / 2, 0, pile + 0.0024]}>{children}</group>
      <group position={[0, 0, pile + 0.0026]} rotation={[0, -open, 0]}><DocketBoard map={map} eyeletX={[w / 2 - 0.016, -w / 2 + 0.016]} />{ribbon && ribbon.slide < 0.98 && <group position={[w / 2, 0, 0.001]}><Ribbon pose={ribbon} half={w / 2 - 0.014} /></group>}</group>
    </group>
  );
};

/** Kraft envelope torn open along its top, a sheet looking out. In XZ, top towards -Z. */
export const TornEnvelope: React.FC<{ locale: PaperLocale }> = ({ locale }) => {
  const [w, h] = [0.225, 0.11], kraft = blankSheet('buff', [w, h], 11), letter = blankSheet('cream', [0.2, 0.1], 4, true), torn = (seed: number, y: number) => (v: number, u: number) => (v > 0.999 ? y + 0.007 * (rnd(Math.floor(u * 40), seed) - 0.5) + 0.005 * Math.sin(u * 13 + seed) : null);
  const face = (seed: number, y: number, z: number) => { const cut = torn(seed, y), wave = handled(w, h, seed, 0.5); return { w, h, nu: 60, nv: 6, deckle: 0.0002, deform: (x: number, yy: number): V3 => { const c = cut(yy / h + 0.5, x / w + 0.5), q = wave(x, c ?? yy); return [q[0], q[1], q[2] + z + (c !== null ? 0.002 : 0)]; } }; };
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0005, 0]}>
      <PaperSheet maps={kraft} shape={face(3, h / 2 + 0.002, 0)} /><PaperSheet maps={letter} shape={{ w: 0.2, h: 0.1, deform: (x, y) => [x + 0.004, y + 0.022, 0.0011 + 0.0006 * Math.sin(x * 40)] }} /><PaperSheet maps={kraft} shape={face(8, h / 2 - 0.012, 0.0018)} />
      <mesh position={[w / 2 - 0.021, h / 2 - 0.035, 0.0036]} rotation={[0, 0, 0.05]} material={flat('sticker', stickerTexture(locale, 512, usePaperForms()), 0.7, true)} receiveShadow><planeGeometry args={[0.024, 0.031]} /></mesh>
      <group position={[-0.02, -0.018, 0.0036]} rotation={[Math.PI / 2, 0, 0]}><Built build={(q) => waxSeal(q)} /></group>
    </group>
  );
};
export const DutySticker: React.FC<{ locale: PaperLocale; position: V3; rotationZ?: number; k?: number }> = ({ locale, position, rotationZ = 0, k = 1 }) => <mesh position={position} rotation={[0, 0, rotationZ]} scale={k} material={flat('sticker', stickerTexture(locale, 512, usePaperForms()), 0.7, true)} receiveShadow castShadow><planeGeometry args={[0.024, 0.031]} /></mesh>;

/** Record bundle tied in red tape: boards, loose papers and a bow. Stands on y = 0 with its spine to +Z. */
export const bundle = (h: Heap, w: number, tall: number, d: number, s: number) => {
  const n = 9, th = w / n; h.add('matte', ['#6f4e2b', '#7a5a33', '#57472e', '#5d2b21'][Math.floor(rnd(s, 2) * 4)], box(0.004, tall, d, [-w / 2, tall / 2, 0]), box(0.004, tall, d, [w / 2, tall / 2, 0]));
  for (let i = 0; i < n; i++) h.add('matte', ['#a8976c', '#95865f', '#b5a680', '#857755', '#9c8a5e'][Math.floor(rnd(i, s + 6) * 5)], box(th * 0.82, tall * (0.9 + 0.09 * rnd(i, s)), d * (0.9 + 0.09 * rnd(i, s + 1)), [-w / 2 + th * (i + 0.5), tall * 0.47, 0.01 * (rnd(i, s + 2) - 0.4)], [0.02 * (rnd(i, s + 3) - 0.5), 0, 0]));
  const tapeC = ['#741d1b', '#6b5a3c', '#741d1b', '#7f2b22'][Math.floor(rnd(s, 14) * 4)]; for (const y of rnd(s, 13) > 0.5 ? [0.3, 0.68] : [0.5]) h.add('cloth', tapeC, box(w + 0.014, 0.012, d + 0.012, [0, tall * y, 0])); if (rnd(s, 12) > 0.45) h.add('cloth', '#741d1b', box(0.02, 0.05, 0.004, [0.006, tall * 0.6, d / 2 + 0.008], [0, 0, 0.3]), box(0.018, 0.045, 0.004, [-0.01, tall * 0.61, d / 2 + 0.008], [0, 0, -0.35]));
  if (rnd(s, 15) > 0.4) h.add('matte', '#b8aa84', box(w * 0.7, 0.05, 0.002, [0, tall * 0.48, d / 2 + 0.004]));
};
/** Flat pile of dockets. */
export const docketPile = (h: Heap, n: number, s: number) => { let y = 0; for (let i = 0; i < n; i++) { const t = 0.008 + 0.014 * rnd(i, s), a = 0.3 * (rnd(i, s + 1) - 0.5), at = y; h.place([0.02 * (rnd(i, s + 2) - 0.5), at, 0.02 * (rnd(i, s + 3) - 0.5)], a, () => { h.add('matte', ['#a37a48', '#8d673a', '#7d2f28', '#6d7a5c'][Math.floor(rnd(i, s + 4) * 4)], box(0.25, 0.002, 0.35, [0, 0.001, 0]), box(0.25, 0.002, 0.35, [0, t - 0.001, 0])).add('matte', '#d8caa2', box(0.236, t - 0.004, 0.33, [0.003, t / 2, 0])); if (i % 2 === 0 || i === n - 1) h.add('cloth', '#96211f', box(0.253, t + 0.0015, 0.011, [0, t / 2, 0.02])); }); y += t; } return y; };
/** Round rack with six hanging stamps. */
export const stampCarousel = (h: Heap) => {
  h.add('metal', '#6e716c', turned([[0.062, 0], [0.064, 0.003], [0.05, 0.009], [0.006, 0.012], [0.005, 0.17], [0.012, 0.176], [0.008, 0.186], [0, 0.188]], 36), new THREE.TorusGeometry(0.052, 0.0022, 8, 40).rotateX(Math.PI / 2).translate(0, 0.145, 0));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + 0.2, x = Math.cos(a) * 0.055, z = Math.sin(a) * 0.055; h.add('metal', '#6e716c', rod([0, 0.145, 0], [x, 0.145, z], 0.0016, 6)); if (i === 1) continue; h.add('wood', [TEAK, '#6a3d1e', '#8a5a30'][i % 3], turned([[0, 0.152], [0.008, 0.15], [0.0105, 0.142], [0.006, 0.124], [0.006, 0.112], [0.011, 0.1]], 16, [x * 1.12, 0, z * 1.12]), box(0.026, 0.012, i % 2 ? 0.026 : 0.04, [x * 1.12, 0.094, z * 1.12], [0, -a, 0])).add('metal', BRASS, turned([[0.0112, 0.1], [0.0112, 0.106]], 16, [x * 1.12, 0, z * 1.12])).add('matte', ['#7d2a22', '#3a2a5e'][i % 2], box(0.024, 0.005, i % 2 ? 0.024 : 0.038, [x * 1.12, 0.086, z * 1.12], [0, -a, 0])); }
};
export const swing = (time: number, wide = 0.7) => wide * Math.sin(time * 0.62) * (1 - 0.12 * Math.abs(Math.sin(time * 0.62)));
/** Metal table fan with a wire cage; the head turns from side to side, blades run at `spin` radians a second. */
export const TableFan: React.FC<{ time: number; spin?: number }> = ({ time, spin = 17 }) => (
  <group name="TableFan">
    <Built build={(h) => h.add('leaf', '#5d7a6c', turned([[0.095, 0], [0.1, 0.006], [0.092, 0.022], [0.05, 0.035], [0.022, 0.05], [0.017, 0.16], [0.024, 0.17], [0, 0.18]], 36)).add('gloss', '#e3dcc6', box(0.02, 0.008, 0.01, [0, 0.028, 0.075]))} />
    <group position={[0, 0.21, 0]} rotation={[0, swing(time), 0]}>
      <Built build={(h) => {
        h.add('leaf', '#5d7a6c', turned([[0, -0.12], [0.03, -0.115], [0.046, -0.09], [0.048, -0.03], [0.03, 0], [0.01, 0.01]], 28).rotateX(Math.PI / 2)).add('metal', '#a9aba4', new THREE.TorusGeometry(0.036, 0.004, 8, 28).translate(0, 0, 0.088));
        const cage = (r: number) => 0.05 + 0.035 * Math.sqrt(Math.max(0, 1 - (r / 0.17) ** 2)); for (const s of [0, 1]) for (const r of [0.06, 0.1, 0.14, 0.17]) h.add('metal', '#a9aba4', new THREE.TorusGeometry(r, r > 0.16 ? 0.003 : 0.0012, 5, 48).translate(0, 0, s ? cage(r) : 0.1 - cage(r)));
        for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.2832, p = (r: number, f: boolean): V3 => [Math.cos(a) * r, Math.sin(a) * r, f ? cage(r) : 0.1 - cage(r)]; for (const f of [true, false]) h.add('metal', '#a9aba4', rod(p(0.036, f), p(0.11, f), 0.001, 4), rod(p(0.11, f), p(0.17, f), 0.001, 4)); }
      }} />
      <group position={[0, 0, 0.05]} rotation={[0, 0, time * spin]}><Built build={(h) => { h.add('metal', '#8f938c', turned([[0, 0.02], [0.02, 0.014], [0.026, 0], [0.02, -0.012]], 24).rotateX(Math.PI / 2)); for (let i = 0; i < 3; i++) h.add('gloss', '#7f8f86', sheet(8, 8, (u, v) => { const r = 0.02 + v * 0.13, a = (u - 0.5) * (0.5 + 0.75 * Math.sin(v * 2.6)); return [Math.cos(a) * r, Math.sin(a) * r, (u - 0.5) * 0.03]; }).rotateZ(i * 2.0944), sheet(8, 8, (u, v) => { const r = 0.02 + v * 0.13, a = (0.5 - u) * (0.5 + 0.75 * Math.sin(v * 2.6)); return [Math.cos(a) * r, Math.sin(a) * r, (0.5 - u) * 0.03 - 0.0005]; }).rotateZ(i * 2.0944)); }} /></group>
    </group>
  </group>
);
/** For moves that start and stop: 0 before, 1 after, eased between. */
export const during = (t: number, a: number, b: number) => smooth(span(t, a, b));
