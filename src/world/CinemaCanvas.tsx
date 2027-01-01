import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { HiddenPixels } from './hiddenPixels';
import { useModels, type ModelName } from './importedModels';
import { useScans } from './scans';

const NONE: readonly ModelName[] = [];

/** Shared film look: AgX response (skin stays skin-coloured in hard sun), gentle grade, soft vignette. */
export const CinemaCanvas: React.FC<{
  fov: number;
  near?: number;
  far?: number;
  exposure?: number;
  contrast?: number;
  saturation?: number;
  /** Ready-made models this scene uses; the frame waits for them. */
  models?: readonly ModelName[];
  children: React.ReactNode;
}> = ({ fov, near = 0.1, far = 320, exposure = 1.12, contrast = 1.14, saturation = 1.16, models = NONE, children }) => {
  const { width, height } = useVideoConfig();
  const scans = useScans(), imported = useModels(models), ready = scans && imported;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: `contrast(${contrast}) saturate(${saturation})` }}>
        {ready && <ThreeCanvas
          width={width} height={height} shadows="soft" camera={{ fov, near, far }}
          gl={{ antialias: true, toneMapping: THREE.AgXToneMapping, toneMappingExposure: exposure }}
        >
          <HiddenPixels />
          {children}
        </ThreeCanvas>}
      </AbsoluteFill>
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 58%, rgba(14,12,10,0.34) 118%)' }} />
    </AbsoluteFill>
  );
};
