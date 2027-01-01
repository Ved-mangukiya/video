import React, { useEffect, useMemo, useState } from 'react';
import { cancelRender, continueRender, delayRender, getStaticFiles, staticFile } from 'remotion';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import list from '../../config/rocketbox_people.json';
import { realMaterial } from '../world/realMaterial';

/**
 * Ready-made people with a skeleton and recorded movements (Microsoft Rocketbox, MIT licence).
 * Fetched by scripts/humans/fetch_rocketbox.py into public/cc0/rocketbox. They stand on y = 0, look along +Z and are in metres.
 * The pose comes only from the time given, so every render worker draws the same frame.
 */
export type PersonName = keyof typeof list.people;
export type MoveName = keyof typeof list.moves;
const BASE = 'cc0/rocketbox/';
const people = new Map<PersonName, THREE.Group>(), moves = new Map<MoveName, THREE.AnimationClip>(), pending = new Map<string, Promise<void>>();
const fileOf = (path: string) => path.split('/').pop()!.replace(/ /g, '_').replace(/\.tga$/, path.includes('opacity') ? '.png' : '.jpg');
const have = (name: string) => getStaticFiles().some((f) => f.name === BASE + name);
const readFbx = async (name: string) => {
  // The pictures are set by hand below, so the loader must not look for the TGA files named inside the FBX.
  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.(tga|bmp|png|jpe?g|psd)$/i, { setPath() { return this; }, load: () => new THREE.Texture() } as unknown as THREE.Loader);
  return new FBXLoader(manager).parse(await (await fetch(staticFile(BASE + name))).arrayBuffer(), '');
};
const picture = async (name: string, colour: boolean) => {
  const t = await new THREE.TextureLoader().loadAsync(staticFile(BASE + name));
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
};

const loadPerson = async (name: PersonName) => {
  const files = Object.keys(list.people[name].files).map(fileOf), root = await readFbx(`${name}/${files.find((f) => f.endsWith('.fbx'))!}`), made = new Map<string, Promise<THREE.Material>>();
  const material = (source: string) => {
    const part = source.split('_').pop()!; // body, head, opacity (hair and lashes) or a thing that is worn
    let m = made.get(part);
    if (!m) {
      const file = (kind: string) => files.find((f) => f.includes(`_${part}_${kind}`));
      m = (async () => {
        const map = await picture(`${name}/${file('color')!}`, true), normal = file('normal'), shine = file('specular');
        const base = new THREE.MeshStandardMaterial({ name: `${name}_${part}`, map, normalMap: normal ? await picture(`${name}/${normal}`, false) : null, roughness: part === 'stetoskop' ? 0.4 : 0.8, metalness: 0 });
        return realMaterial(base, part === 'opacity' ? 'hair' : part === 'head' ? 'skin' : part === 'body' ? 'person' : 'thing', { unit: 0.01, gloss: part === 'head' && shine ? await picture(`${name}/${shine}`, false) : undefined });
      })();
      made.set(part, m);
    }
    return m;
  };
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  for (const o of meshes) {
    o.material = Array.isArray(o.material) ? await Promise.all(o.material.map((m: THREE.Material) => material(m.name))) : await material((o.material as THREE.Material).name);
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
  }
  root.updateMatrixWorld(true);
  people.set(name, root);
};
const loadMove = async (name: MoveName) => {
  const clip = (await readFbx(`moves/${fileOf(list.moves[name].file)}`)).animations[0];
  // Bones keep the person's own lengths: only turns are used, and the path of the hips.
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || /^Bip01(_Pelvis)?\.position$/.test(t.name));
  moves.set(name, clip);
};
const once = (key: string, job: () => Promise<void>) => { let p = pending.get(key); if (!p) { p = job(); pending.set(key, p); } return p; };

/** Holds the frame until these people and movements are read. Call it outside the canvas. Missing files are left out. */
export const useRocketbox = (who: readonly PersonName[], how: readonly MoveName[]): boolean => {
  const [ready, setReady] = useState(false), [handle] = useState(() => delayRender('Loading people'));
  useEffect(() => {
    let live = true;
    const jobs = [
      ...who.filter((n) => Object.keys(list.people[n].files).every((f) => have(`${n}/${fileOf(f)}`))).map((n) => once(n, () => loadPerson(n))),
      ...how.filter((n) => have(`moves/${fileOf(list.moves[n].file)}`)).map((n) => once(n, () => loadMove(n))),
    ];
    Promise.all(jobs).then(() => { if (live) setReady(true); }, (e: unknown) => cancelRender(e));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready) continueRender(handle); }, [ready, handle]);
  return ready;
};

/** One person in one recorded movement, at `time` seconds. The movement starts again when it ends; a walk goes on in its direction. */
export const RocketboxPerson: React.FC<{ person: PersonName; move?: MoveName; time?: number; height?: number }> = ({ person, move, time = 0, height }) => {
  const source = people.get(person), clip = move && moves.get(move);
  const made = useMemo(() => {
    if (!source) return null;
    const body = clone(source), tall = new THREE.Box3().setFromObject(source).getSize(new THREE.Vector3()).y, mixer = new THREE.AnimationMixer(body);
    const step = new THREE.Vector3();
    if (clip) {
      mixer.clipAction(clip).play();
      // How far one round of the movement carries the hips. A walk goes on from there instead of jumping back.
      const hips = body.getObjectByName('Bip01'), at = (s: number) => { mixer.setTime(s); body.updateMatrixWorld(true); return hips ? body.worldToLocal(hips.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(); };
      const from = at(0); step.copy(at(clip.duration - 1e-3)).sub(from).setY(0); if (step.length() < 50) step.set(0, 0, 0);
    }
    return { body, mixer, step, scale: height ? height / tall : 0.01 };
  }, [source, clip, height]);
  if (!made) return null;
  if (clip) { made.mixer.setTime(time % clip.duration); made.body.position.copy(made.step).multiplyScalar(Math.floor(time / clip.duration)); }
  return <group scale={made.scale} name={person}><primitive object={made.body} /></group>;
};
