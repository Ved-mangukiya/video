import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap, rod } from '../../../surat/streetKit';
import { Clinic, glowTexture, soft } from './clinicKit';
import { WING, type V3 } from './layout';

const W = WING.width, H = WING.height, LEAF = W / 2, PORT = { y: 1.52 - 0.16, w: 0.28, h: 0.46 }, STEEL = '#c8cece';

/** Rounded-end window outline. */
const pill = (w: number, h: number) => { const s = new THREE.Shape(), r = w / 2, k = h / 2 - r; s.absarc(0, k, r, 0, Math.PI, false); s.absarc(0, -k, r, Math.PI, Math.PI * 2, false); s.closePath(); return s; };
const ring = (w: number, h: number, rim: number, depth: number, x: number, y: number, z: number) => { const s = pill(w + rim * 2, h + rim * 2); s.holes.push(pill(w, h)); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 18 }).translate(x, y, z); };

/** Frame, two shut leaves, push bars, kick plates, closers with their arms. Local +Z looks down the corridor. */
const build = (h: Heap) => {
  h.add('metal', '#8d9594', ...[-1, 1].map((s) => box(0.1, H + 0.1, 0.24, [s * (W / 2 + 0.05), (H + 0.1) / 2, 0.0])), box(W + 0.2, 0.1, 0.24, [0, H + 0.05, 0]), ...[-1, 1].map((s) => box(0.035, H + 0.135, 0.02, [s * (W / 2 + 0.115), (H + 0.13) / 2, 0.125])), box(W + 0.265, 0.035, 0.02, [0, H + 0.115, 0.125]));
  for (const s of [-1, 1]) {
    const x = (s * LEAF) / 2, w = LEAF - 0.012, z = 0.0, face = z + 0.0235, port = new THREE.Shape();
    port.moveTo(-w / 2, WING.sill); port.lineTo(w / 2, WING.sill); port.lineTo(w / 2, H - 0.006); port.lineTo(-w / 2, H - 0.006); port.closePath();
    const hole = pill(PORT.w, PORT.h); port.holes.push(new THREE.Path(hole.getPoints(20).map((p) => new THREE.Vector2(p.x, p.y + PORT.y))));
    h.add('wood', '#6e5d4e', new THREE.ExtrudeGeometry(port, { depth: 0.044, bevelEnabled: false }).translate(x, 0, z - 0.022));
    h.add('matte', '#1b1d1d', ring(PORT.w, PORT.h, 0.016, 0.008, x, PORT.y, face)).add('metal', STEEL, ring(PORT.w + 0.032, PORT.h + 0.032, 0.022, 0.004, x, PORT.y, face));
    h.add('metal', STEEL, box(w - 0.02, 0.32, 0.003, [x, WING.sill + 0.175, face + 0.001]), box(0.03, H - 0.4, 0.004, [s * 0.024, H / 2 + 0.16, face + 0.001]));
    // Push bar on two brackets.
    h.add('metal', STEEL, soft(w - 0.2, 0.05, 0.022, [x, 1.02 - 0.16 + 0.1, face + 0.07], 0.01), ...[-1, 1].map((e) => box(0.035, 0.06, 0.07, [x + e * (w / 2 - 0.15), 0.96, face + 0.035])), ...[-1, 1].map((e) => box(0.05, 0.1, 0.005, [x + e * (w / 2 - 0.15), 0.96, face + 0.003])));
    // Closer body on the leaf, arm folded to the lintel.
    const cy = H - 0.075, hx = s * (W / 2 - 0.24);
    h.add('metal', '#7f8786', soft(0.27, 0.06, 0.055, [hx, cy, face + 0.029], 0.008), rod([hx - s * 0.07, cy + 0.03, face + 0.03], [hx - s * 0.07, cy + 0.052, face + 0.03], 0.012, 12));
    h.add('metal', '#969e9d', rod([hx - s * 0.07, cy + 0.05, face + 0.03], [hx - s * 0.24, cy + 0.055, face + 0.17], 0.009, 8), rod([hx - s * 0.24, cy + 0.055, face + 0.17], [hx + s * 0.02, H + 0.05, 0.125], 0.009, 8), box(0.06, 0.03, 0.02, [hx + s * 0.02, H + 0.05, 0.13]));
    for (const y of [0.24, 1.1, 1.98]) h.add('metal', '#a4acaa', rod([s * (W / 2 - 0.002), y - 0.055, 0.03], [s * (W / 2 - 0.002), y + 0.055, 0.03], 0.0085, 10));
  }
  h.add('matte', '#17191a', box(0.012, H - 0.03, 0.03, [0, H / 2 + 0.005, 0.012]));
};

/** Frosted wired glass, lit from behind: brighter low down where the lamp beyond is nearer, never see-through. */
const wireGlass = () => {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 168; c.height = 276;
  const g = x.createRadialGradient(84, 170, 10, 84, 150, 190); g.addColorStop(0, '#fff0d0'); g.addColorStop(0.5, '#f0d9b2'); g.addColorStop(1, '#b98f5c'); x.fillStyle = g; x.fillRect(0, 0, 168, 276);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${i % 2 ? '255,246,224' : '120,88,50'},0.05)`; x.fillRect((i * 73.13) % 168, (i * 151.7) % 276, 3, 3); }
  x.strokeStyle = 'rgba(58,44,30,0.8)'; x.lineWidth = 1.5; for (let i = -14; i < 26; i++) { x.beginPath(); x.moveTo(i * 15, 0); x.lineTo(i * 15 + 159, 276); x.moveTo(i * 15 + 159, 0); x.lineTo(i * 15, 276); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
/** Light that creeps out under the leaves and fades along the tiles. */
const bleed = () => {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, w = 128, d = 128; c.width = w; c.height = d;
  const im = x.createImageData(w, d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const v = j / (d - 1), u = Math.abs(i / (w - 1) - 0.5) * 2, spread = 0.72 + 0.28 * v, e = Math.max(0, 1 - Math.max(0, u / spread - 0.62) / 0.38), k = 255 * e * e * (3 - 2 * e) * (0.62 * Math.exp(-v * 13) + 0.38 * Math.exp(-v * 3.6)) * (1 - v), o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = k; im.data[o + 3] = 255; }
  x.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
};

/** The shut double door at the end of the corridor. What is behind it is never shown, only the warm light around it. */
export const WingDoors: React.FC<{ position: V3 }> = ({ position }) => {
  const { glass, pane, floor, halo } = useMemo(() => ({
    glass: new THREE.ShapeGeometry(pill(PORT.w + 0.01, PORT.h + 0.01), 20),
    pane: new THREE.MeshBasicMaterial({ map: wireGlass(), color: new THREE.Color('#ffffff').multiplyScalar(0.74) }),
    floor: new THREE.MeshBasicMaterial({ map: bleed(), color: '#f2dfbe', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    halo: new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#f0d0a0', transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false }),
  }), []);
  useMemo(() => { const uv = glass.getAttribute('uv') as THREE.BufferAttribute, p = glass.getAttribute('position'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.29 + 0.5, p.getY(i) / 0.47 + 0.5); }, [glass]);
  return (
    <group position={position}>
      <Clinic build={build} shadow={false} />
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * LEAF) / 2, PORT.y, 0]}>
          <mesh geometry={glass} material={pane} position={[0, 0, 0.004]} />
          <mesh material={halo} position={[0, 0, 0.06]} renderOrder={5}><planeGeometry args={[0.95, 1.25]} /></mesh>
          <mesh material={halo} position={[s * 0.02, -0.03, 0.55]} renderOrder={5}><planeGeometry args={[1.5, 1.9]} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.009, -0.01]}><planeGeometry args={[W, WING.sill]} /><meshBasicMaterial color="#ffe3b4" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI]} position={[0, 0.0035, 1.22]} material={floor} renderOrder={4} scale={[-1, 1, 1]}><planeGeometry args={[2.5, 2.4]} /></mesh>
      <pointLight position={[0, 1.05, 1.5]} intensity={1.1} color="#f2cd96" distance={5} decay={2} />
    </group>
  );
};
