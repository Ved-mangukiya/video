import React, { useMemo } from 'react';
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import exampleClient from '../../config/example.client.json';
import { FourthWallHook } from '../components/FourthWallHook';
import { ModularHeader } from '../components/ModularHeader';
import { ReadabilityScrim } from '../components/ReadabilityScrim';
import { SafeAreaGuidesOverlay } from '../components/SafeAreaGuidesOverlay';
import { SignatureEndCard } from '../components/SignatureEndCard';
import { SubtitleOverlay } from '../components/SubtitleOverlay';
import { DEFAULT_FONTS } from '../config/defaults';
import { resolveStudioConfig } from '../config/resolveConfig';
import type { BrandingSlots, StudioConfigInput, VideoLocale } from '../types';
import { ALL_FONT_SLOTS, useStudioFonts } from '../utils/loadFonts';

/** Pages for judging lettering and layout by eye, one per frame. Not part of any film. */
const GUJARATI = ['શ્વ', 'પ્ર', 'જ્વ', 'ત્ર', 'દ્ગ', 'ર્મ', 'કિ', 'કી', 'કુ', 'કૂ'];
const HINDI = ['श्व', 'प्र', 'ज्व', 'त्र', 'द्ग', 'र्म', 'कि', 'की', 'कु', 'कू'];
const GUJARATI_LINE = 'સુરતનો વિશ્વાસ, પરિવારની સુરક્ષા અને ઉજ્જવળ ભવિષ્ય — દરેક પગલે માર્ગદર્શન.';
const HINDI_LINE = 'भविष्य की सुरक्षा, विश्वास और समृद्धि — राष्ट्रीय स्वास्थ्य एवं वित्तीय प्रशिक्षण केंद्र (प्रत्येक परिवार के लिए)।';
const GUJARATI_FACES: Array<[string, number[]]> = [['Studio Sans Gujarati', [400, 500, 600, 700]], ['Noto Serif Gujarati', [400, 600, 700]], ['Anek Gujarati', [400, 600, 700]], ['Hind Vadodara', [400, 500, 600, 700]], ['Shrikhand', [400]]];
const HINDI_FACES: Array<[string, number[]]> = [['Studio Sans Devanagari', [400, 500, 600, 700]], ['Noto Serif Devanagari', [400, 600, 700]]];
const LATIN_FACES: Array<[string, number[]]> = [['Studio Sans', [400, 600, 700]], ['Noto Serif', [400, 600, 700]]];
const INK = '#1B2A26', PAPER = '#F2F3EC';

const svg = (w: number, h: number, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;
/** Plain shapes that touch every edge, so any clipping shows. */
const LOGO = {
  square: svg(300, 300, '<rect x="4" y="4" width="292" height="292" fill="none" stroke="#EDB945" stroke-width="8"/><circle cx="150" cy="150" r="104" fill="#EDB945"/><rect x="118" y="46" width="64" height="208" fill="#14312B"/>'),
  tall: svg(200, 600, '<rect x="4" y="4" width="192" height="592" fill="none" stroke="#EDB945" stroke-width="8"/><path d="M100 40 L170 200 L30 200Z M30 230h140v140H30Z" fill="#EDB945"/><circle cx="100" cy="480" r="72" fill="#EDB945"/>'),
  wide: svg(1000, 200, '<rect x="4" y="4" width="992" height="192" fill="none" stroke="#14312B" stroke-width="8"/><circle cx="100" cy="100" r="62" fill="#14312B"/><path d="M210 162 L290 38 L370 162Z M420 38h120v124H420Z M600 38h330v36H600Z M600 126h240v36H600Z" fill="#14312B"/>'),
};
const BANNER = svg(1600, 900, '<rect width="1600" height="900" fill="#2C5B4F"/><path d="M0 900 L520 260 L900 720 L1180 420 L1600 900Z" fill="#1B3F37"/><circle cx="1220" cy="230" r="120" fill="#EDB945"/>');

/** Every family shows the same letters, large, on a line that marks top and bottom of the type. */
const Sheet: React.FC<{ letters: string[]; line: string; faces: Array<[string, number[]]> }> = ({ letters, line, faces }) => {
  const { width } = useVideoConfig(), tall = width < 1500, size = tall ? 62 : 74;
  return (
    <AbsoluteFill style={{ background: PAPER, color: INK, padding: tall ? '60px 44px' : '30px 60px', justifyContent: 'space-between' }}>
      {faces.map(([family, weights]) => (
        <div key={family}>
          <div style={{ font: '500 20px "Studio Sans"', opacity: 0.75, marginBottom: 4 }}>{family}, weights {weights.join(', ')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${letters.length}, 1fr)`, fontFamily: `"${family}"`, fontWeight: weights.at(-1), fontSize: size * (faces.length > 3 || tall ? 1 : 1.5), lineHeight: 1.5, background: 'rgba(27, 42, 38, 0.07)' }}>{letters.map((l) => <span key={l} style={{ textAlign: 'center' }}>{l}</span>)}</div>
          {(faces.length > 3 ? [weights[0]] : weights).map((w) => <div key={w} style={{ fontFamily: `"${family}", "Studio Sans"`, fontWeight: w, fontSize: tall ? 30 : 34, lineHeight: 1.5, marginTop: 4 }}>{line}</div>)}
        </div>
      ))}
    </AbsoluteFill>
  );
};

/** Bright sky above, dark street below: the two hardest grounds for light letters. */
const Ground: React.FC = () => <AbsoluteFill style={{ background: 'linear-gradient(#A9B7BD 0%, #C9CCC4 30%, #8C8372 52%, #4B4A46 78%, #2E2F30 100%)' }} />;

const page = (locale: VideoLocale, branding: Partial<BrandingSlots>, show: { header?: boolean; hook?: boolean; end?: boolean; caption?: string }) => ({ locale, branding, show });
const LONG = { title: { en: 'Guidance for every family through every form, office and certificate', hi: 'राष्ट्रीय स्वास्थ्य एवं वित्तीय प्रशिक्षण केंद्र, प्रत्येक परिवार के लिए' }, subtitle: { en: 'Scholarships, property records, pensions and nominations explained in plain words, one paper at a time', hi: 'छात्रवृत्ति, संपत्ति के दस्तावेज़, पेंशन और नामांकन की पूरी जानकारी सरल शब्दों में, एक-एक काग़ज़ करके, हर दिन' } };
const NONE: Partial<BrandingSlots> = { logoImagePath: '', logoFallbackText: '', title: '', subtitle: '', badgeText: '' };
const example = exampleClient as unknown as StudioConfigInput;
const end = (o: Partial<BrandingSlots['endCard']>) => ({ endCard: { ...example.branding.endCard!, ...o } });
const PAGES = [
  page('hi', { ...LONG, logoImagePath: LOGO.square, logoAspectHint: 'square' }, { header: true, caption: '[warm] रुकिए — [calm, confident] अपने परिवार के कल की योजना आज से शुरू करें, क्योंकि हर काग़ज़ का अपना सही समय होता है।' }),
  page('en', { ...LONG, logoImagePath: LOGO.tall, logoAspectHint: 'tall', badgeText: 'Free first visit' }, { header: true, caption: '[curious] Wait — [whispers, slowly] why do families wait too long before they ask someone which paper they really need today?' }),
  page('hi', { logoImagePath: LOGO.wide, logoAspectHint: 'wide', logoPillBg: '#F5F6EF' }, { header: true, caption: 'સુરતનો વિશ્વાસ, પરિવારની સુરક્ષા અને ઉજ્જવળ ભવિષ્ય' }),
  page('hi', {}, { hook: true }),
  page('en', {}, { hook: true }),
  page('hi', { logoImagePath: LOGO.square, logoAspectHint: 'square' }, { end: true }),
  page('en', { logoImagePath: LOGO.wide, logoAspectHint: 'wide', logoPillBg: '#F5F6EF', bannerImagePath: BANNER, ...end({ showBanner: true }) }, { end: true }),
  page('en', {}, { end: true }),
  // Empty slots: a header with a title only, no captions, and an end card with one contact and nothing else.
  page('en', { ...NONE, title: 'Only a title' }, { header: true }),
  page('en', { ...NONE, ...end({ tagline: '', ctaText: '', disclaimer: '', contactFields: [{ id: 'a', kind: 'phone', label: 'Phone', value: '' }, { id: 'b', kind: 'email', label: 'Email', value: 'hello@example.com' }, { id: 'c', kind: 'website', label: 'Website', value: '' }] }) }, { end: true }),
  page('en', NONE, { header: true }),
];
export const FONT_STRESS_FRAMES = 3 + PAGES.length;

const OverlayPage: React.FC<{ index: number }> = ({ index }) => {
  const { width, height } = useVideoConfig(), orientation = width < height ? 'portrait' : 'landscape', { locale, branding, show } = PAGES[index];
  const config = useMemo(() => resolveStudioConfig({ ...example, branding: { ...example.branding, ...branding } }), [branding]), { colors, fonts } = config.branding;
  return (
    <>
      <Ground />
      {/* Every page shows the moment 2.4 s into its overlay, when all of it has arrived. */}
      <Sequence from={index + 3 - 72}>
        <ReadabilityScrim color={colors.bgSecondary} orientation={orientation} top={show.header ? 1 : 0} bottom={show.hook ? 1 : 0} />
        {show.header && <ModularHeader config={config} orientation={orientation} locale={locale} />}
        {show.hook && <FourthWallHook config={config} orientation={orientation} locale={locale} />}
        {show.caption && <SubtitleOverlay captions={[{ startSec: 0, endSec: 5, raw: show.caption }]} orientation={orientation} accentColor={colors.captionActiveWord} safeArea={config.safeArea[orientation]} colors={colors} fonts={fonts} />}
        {show.end && <SignatureEndCard config={config} orientation={orientation} locale={locale} />}
      </Sequence>
      <SafeAreaGuidesOverlay safeArea={config.safeArea[orientation]} orientation={orientation} />
    </>
  );
};

export const FontStress: React.FC = () => {
  const frame = useCurrentFrame(), ready = useStudioFonts(DEFAULT_FONTS, ALL_FONT_SLOTS);
  if (!ready) return null;
  if (frame === 0) return <Sheet letters={GUJARATI} line={GUJARATI_LINE} faces={GUJARATI_FACES} />;
  if (frame === 1) return <Sheet letters={HINDI} line={HINDI_LINE} faces={HINDI_FACES} />;
  if (frame === 2) return <Sheet letters={['R', 'a', 'g', '&', '0', '7', '₹', 'é', 'ā', 'Q']} line="Every stage of life starts with a paper. Which form did they ask you for this time?" faces={LATIN_FACES} />;
  return <OverlayPage index={Math.min(PAGES.length, frame - 2) - 1} />;
};
