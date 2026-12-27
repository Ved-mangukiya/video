import React from 'react';
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { ShaderOverlay } from '../../libraries/effects/ShaderPresets';
import { ModularHeader } from '../components/ModularHeader';
import { SignatureEndCard } from '../components/SignatureEndCard';
import { SubtitleOverlay } from '../components/SubtitleOverlay';
import { VideoCompositionProps } from '../types';

export const DiagnosticTimeline2D: React.FC<VideoCompositionProps> = ({
  orientation,
  locale,
  config,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isPortrait = orientation === 'portrait';

  const endCardFrames = config.endCard.enabled ? Math.round(config.endCard.durationSec * fps) : 0;
  const mainFrames = Math.max(fps, durationInFrames - endCardFrames);
  const framesPerStage = Math.max(1, Math.floor(mainFrames / config.scenes.length));

  const currentIdx = Math.min(
    config.scenes.length - 1,
    Math.floor(frame / framesPerStage)
  );
  const stageFrame = frame - currentIdx * framesPerStage;
  const stage = config.scenes[currentIdx];

  const cardSpring = spring({
    frame: stageFrame,
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  const slideY = interpolate(cardSpring, [0, 1], [60, 0]);
  const captions = config.locales[locale]?.captions ?? config.locales.en.captions;

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(155deg, ${config.project.theme.bgPrimary} 0%, ${config.project.theme.bgSecondary} 100%)`,
        fontFamily: "'Noto Sans', 'Plus Jakarta Sans', sans-serif",
      }}
    >
      {/* Flat 2D Vector Grid Backdrop */}
      <AbsoluteFill
        style={{
          opacity: 0.16,
          backgroundImage:
            'linear-gradient(rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.22) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      <ModularHeader config={config} orientation={orientation} />

      {/* 2D Stage Card */}
      {frame < mainFrames && (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            padding: isPortrait ? '190px 52px 260px' : '120px 140px 140px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: isPortrait ? 920 : 1140,
              padding: isPortrait ? '48px 40px' : '44px 52px',
              borderRadius: 22,
              background: 'rgba(15, 29, 58, 0.9)',
              border: `2px solid ${stage.accent}`,
              transform: `translateY(${slideY}px)`,
              opacity: cardSpring,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                padding: '6px 14px',
                borderRadius: 999,
                background: `${stage.accent}24`,
                color: stage.accent,
                fontSize: 16,
                fontWeight: 800,
                letterSpacing: 1.6,
                marginBottom: 18,
              }}
            >
              {stage.tag} · {stage.metric}
            </div>
            <div
              style={{
                fontSize: isPortrait ? 52 : 56,
                fontWeight: 900,
                color: '#FFFFFF',
                lineHeight: 1.12,
                marginBottom: 16,
              }}
            >
              {stage.title}
            </div>
            <div
              style={{
                fontSize: isPortrait ? 28 : 26,
                color: '#CBD5E1',
                lineHeight: 1.45,
              }}
            >
              {stage.detail}
            </div>

            {/* 2D Step Progress Bar */}
            <div style={{ display: 'flex', gap: 10, marginTop: 36 }}>
              {config.scenes.map((s, idx) => (
                <div
                  key={s.id}
                  style={{
                    flex: 1,
                    height: 8,
                    borderRadius: 999,
                    background: idx <= currentIdx ? stage.accent : 'rgba(255,255,255,0.14)',
                  }}
                />
              ))}
            </div>
          </div>
        </AbsoluteFill>
      )}

      <SubtitleOverlay
        captions={captions}
        orientation={orientation}
        accentColor={config.project.theme.accentGold}
      />

      {config.endCard.enabled && (
        <Sequence from={mainFrames} durationInFrames={endCardFrames}>
          <SignatureEndCard config={config} orientation={orientation} />
        </Sequence>
      )}

      <ShaderOverlay preset="clean" grainOpacity={0.025} vignetteStrength={0.25} />
    </AbsoluteFill>
  );
};
