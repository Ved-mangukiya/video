import React, { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { cancelRender, continueRender, delayRender, getStaticFiles, staticFile } from 'remotion';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import list from '../../config/cc0_lights.json';

/**
 * A real place, photographed in all directions with its true light (CC0, config/cc0_lights.json, fetched by
 * scripts/textures/fetch_cc0.py). It lights the models, shows in everything shiny and stands behind them,
 * with its own floor under their feet. This is what makes a ready-made model sit in the picture.
 */
export type PlaceName = keyof typeof list.lights;
const pictures = new Map<PlaceName, THREE.DataTexture>(), pending = new Map<PlaceName, Promise<void>>();
const load = (name: PlaceName) => {
  let p = pending.get(name);
  if (!p) {
    p = new RGBELoader().setDataType(THREE.HalfFloatType).loadAsync(staticFile(`cc0/lights/${name}.hdr`)).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; t.anisotropy = 16; pictures.set(name, t); });
    pending.set(name, p);
  }
  return p;
};
/** Holds the frame until the place is read. Call it outside the canvas. Without the file a plain backdrop is drawn. */
export const usePhotoPlace = (name: PlaceName): boolean => {
  const [there] = useState(() => getStaticFiles().some((f) => f.name === `cc0/lights/${name}.hdr`)), [ready, setReady] = useState(!there), [handle] = useState(() => (there ? delayRender(`Loading the place ${name}`) : null));
  useEffect(() => {
    let live = true;
    if (there) load(name).then(() => { if (live) setReady(true); }, (e: unknown) => cancelRender(e));
    return () => { live = false; };
  }, [name, there]);
  useEffect(() => { if (ready && handle !== null) continueRender(handle); }, [ready, handle]);
  return ready;
};

export interface PlaceLook {
  place: PlaceName;
  /** Turns the place around the models, in radians, so that the best side is behind them. */
  turn?: number;
  /** Height of the photographer's camera above the floor, and how far away the walls are, in metres. */
  eye?: number; radius?: number;
  /** Where the photographer stood, x and z. Near our own camera the photograph keeps its true shape, also on the floor. */
  centre?: [number, number];
  /** 1 = every place has the same middle brightness. */
  gain?: number;
  /** Strength of the one light that throws shadows, and half the width of the area it covers, in metres. */
  sun?: number; area?: number; shade?: number;
  /** Soft light from the camera's side, like a reflector, for faces with the sun behind them. */
  fill?: number;
}
export const PhotoPlace: React.FC<PlaceLook> = ({ place, turn = 0, eye = 1.6, radius = 24, centre = [0, 0], gain = 1, sun = 1.6, area = 6, shade = 0.5, fill = 0 }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), info = list.lights[place], picture = pictures.get(place), level = (gain * 0.34) / info.mean;
  const made = useMemo(() => {
    if (!picture) return null;
    const g = new THREE.PMREMGenerator(gl), light = g.fromEquirectangular(picture).texture; g.dispose();
    const room = new GroundedSkybox(picture, eye, radius, 96); room.position.y = eye - 0.012; room.name = 'PhotoPlace'; room.renderOrder = -10;
    return { light, room };
  }, [gl, picture, eye, radius]);
  if (made) {
    (made.room.material as THREE.MeshBasicMaterial).color.setScalar(level); made.room.rotation.y = turn; made.room.position.x = centre[0]; made.room.position.z = centre[1];
    scene.environment = made.light; scene.environmentIntensity = level; scene.environmentRotation.set(0, turn, 0);
  }
  const from = useMemo(() => new THREE.Vector3(...(info.sun as [number, number, number])).setY(Math.max(info.sun[1], 0.45)).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).multiplyScalar(area * 3), [info, turn, area]);
  return (
    <>
      <color attach="background" args={['#8f9499']} />
      {made && <primitive object={made.room} />}
      <directionalLight position={from} color={new THREE.Color(...(info.sunColour as [number, number, number]))} intensity={sun} castShadow shadow-mapSize={[4096, 4096]} shadow-radius={5} shadow-camera-left={-area} shadow-camera-right={area} shadow-camera-top={area} shadow-camera-bottom={-area} shadow-camera-near={0.1} shadow-camera-far={area * 6} shadow-bias={-0.0002} shadow-normalBias={0.012} />
      {fill > 0 && <directionalLight position={[centre[0] - 3, 3, centre[1] + 4]} color="#fff1e2" intensity={fill} />}
      {/* The floor is in the photograph; only the shadow is added to it. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.001} receiveShadow renderOrder={-5}><planeGeometry args={[area * 6, area * 6]} /><shadowMaterial transparent opacity={shade} depthWrite={false} /></mesh>
    </>
  );
};

/** Dark where things touch, smooth edges, and the same film response as the other scenes. */
export const PhotoFinish: React.FC<{ reach?: number; strength?: number }> = ({ reach = 0.35, strength = 2.2 }) => (
  <EffectComposer multisampling={4}>
    <N8AO aoRadius={reach} distanceFalloff={0.6} intensity={strength} quality="medium" />
    <ToneMapping mode={ToneMappingMode.AGX} />
    <SMAA />
  </EffectComposer>
);
