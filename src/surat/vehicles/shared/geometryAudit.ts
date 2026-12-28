import * as THREE from 'three';

export interface VehicleAudit { size: [number, number, number]; min: [number, number, number]; max: [number, number, number]; triangles: number; calls: number; badNumbers: number; slivers: number; materials: number; heaviest: string; shellWidth: number; wheelClash: string }

const skipped = (o: THREE.Object3D | null, flag: string): boolean => !!o && (o.userData[flag] === true || skipped(o.parent, flag));
const within = (o: THREE.Object3D | null, g: THREE.Object3D): boolean => !!o && (o === g || within(o.parent, g));
/** Anything fixed to the vehicle that passes through a tyre, at whatever steering angle is posed. Lists surface, how deep (mm) and where. */
const wheelClash = (root: THREE.Object3D): string => {
  const wheels: THREE.Object3D[] = [], meshes: THREE.Mesh[] = [], found = new Map<string, [number, string]>();
  root.traverseVisible((o) => { if (o.name.startsWith('Wheel_')) wheels.push(o); if (o instanceof THREE.Mesh && !skipped(o, 'excludeFromBounds')) meshes.push(o); });
  const v = new THREE.Vector3(), t = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], tint = root.matrixWorld.clone().invert();
  wheels.forEach((w, wi) => {
    const inv = w.matrixWorld.clone().invert(); let R = 0, x0 = Infinity, x1 = -Infinity;
    const each = (m: THREE.Mesh, f: (p: THREE.Vector3) => void) => { const p = m.geometry.getAttribute('position'), k = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < p.count; i++) f(v.fromBufferAttribute(p, i).applyMatrix4(k)); };
    const own = meshes.filter((m) => within(m, w));
    own.forEach((m) => each(m, (p) => { R = Math.max(R, Math.hypot(p.y, p.z)); }));
    own.forEach((m) => each(m, (p) => { if (Math.hypot(p.y, p.z) > R * 0.9) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); } }));
    meshes.filter((m) => !within(m, w)).forEach((m) => {
      const p = m.geometry.getAttribute('position'), ix = m.geometry.getIndex(), n = ix ? ix.count : p.count, k = inv.clone().multiply(m.matrixWorld), back = tint.clone().multiply(w.matrixWorld);
      for (let i = 0; i < n; i += 3) {
        t.forEach((q, j) => q.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(k));
        if (Math.min(t[0].x, t[1].x, t[2].x) > x1 || Math.max(t[0].x, t[1].x, t[2].x) < x0 || Math.min(t[0].y, t[1].y, t[2].y) > R || Math.max(t[0].y, t[1].y, t[2].y) < -R || Math.min(t[0].z, t[1].z, t[2].z) > R || Math.max(t[0].z, t[1].z, t[2].z) < -R) continue;
        const c = Math.min(80, Math.max(1, Math.ceil(Math.max(t[0].distanceTo(t[1]), t[1].distanceTo(t[2]), t[2].distanceTo(t[0])) / 0.02)));
        for (let a = 0; a <= c; a++) for (let b = 0; b <= c - a; b++) {
          v.set(0, 0, 0).addScaledVector(t[0], a / c).addScaledVector(t[1], b / c).addScaledVector(t[2], (c - a - b) / c);
          const r = Math.hypot(v.y, v.z), deep = Math.min(R - r, v.x - x0, x1 - v.x); if (r < R * 0.76 || deep < 0.004) continue;
          const key = `${wi}:${m.name || m.userData.material || '?'}`; if (deep > (found.get(key)?.[0] ?? 0)) found.set(key, [deep, v.applyMatrix4(back).toArray().map((q) => q.toFixed(2)).join('/')]);
        }
      }
    });
  });
  return [...found].map(([k, [d, at]]) => `${k} ${(d * 1000).toFixed(0)}mm@${at}`).join(', ') || 'none';
};
/** Measures what is really in the scene: body box without accessories, triangles, draw calls and broken vertices. */
export const auditVehicle = (root: THREE.Object3D): VehicleAudit => {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let triangles = 0, calls = 0, badNumbers = 0, slivers = 0;
  let shellWidth = 0;
  const parts: Array<[string, number]> = [];
  const materials = new Set<THREE.Material>();
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || skipped(o, 'excludeFromBounds')) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.getAttribute('position') as THREE.BufferAttribute, ix = g.getIndex(), n = ix ? ix.count : p.count;
    parts.push([`${o.parent?.parent?.parent?.name || o.parent?.name || ''}/${o.name || o.userData.material || '?'}`, n / 3]); calls += 1; triangles += n / 3; materials.add(o.material as THREE.Material);
    const m = inv.clone().multiply(o.matrixWorld), body = !skipped(o, 'isAccessory');
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (!Number.isFinite(v.x + v.y + v.z)) badNumbers += 1; else if (body) box.expandByPoint(v.applyMatrix4(m)); }
    if (o.name === 'Body_Shell') { g.computeBoundingBox(); shellWidth = Math.max(shellWidth, g.boundingBox!.max.x - g.boundingBox!.min.x); }
    for (let i = 0; i < n; i += 3) { const q = (j: number) => (ix ? ix.getX(i + j) : i + j); a.fromBufferAttribute(p, q(0)); b.fromBufferAttribute(p, q(1)); c.fromBufferAttribute(p, q(2)); if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-18) slivers += 1; }
  });
  const s = box.getSize(v);
  return { size: [s.x, s.y, s.z], min: box.min.toArray(), max: box.max.toArray(), triangles, calls, badNumbers, slivers, shellWidth, materials: materials.size, heaviest: parts.sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, t]) => `${k}:${t}`).join(' '), wheelClash: wheelClash(root) };
};
