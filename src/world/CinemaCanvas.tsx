import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { useScans } from './scans';

/** Shared film look: AgX response (skin stays skin-coloured in hard sun), gentle grade, soft vignette. */
export const CinemaCanvas: React.FC<{
  fov: number;
  near?: number;
  far?: number;
  exposure?: number;
  contrast?: number;
  saturation?: number;
  children: React.ReactNode;
}> = ({ fov, near = 0.1, far = 320, exposure = 1.12, contrast = 1.14, saturation = 1.16, children }) => {
  const { width, height } = useVideoConfig();
  const ready = useScans();
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: `contrast(${contrast}) saturate(${saturation})` }}>
        {ready && <ThreeCanvas
          width={width} height={height} shadows="soft" camera={{ fov, near, far }}
          gl={{ antialias: true, toneMapping: THREE.AgXToneMapping, toneMappingExposure: exposure }}
        >
          {children}
        </ThreeCanvas>}
      </AbsoluteFill>
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 58%, rgba(14,12,10,0.34) 118%)' }} />
    </AbsoluteFill>
  );
};
