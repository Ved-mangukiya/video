/**
 * ElevenLabs v3 / v4 Audio Tag Parser & Subtitle Sanitizer
 *
 * Parses inline natural-language performance cues (e.g. [excited], [whispers],
 * [sighs], [curious], [slowly], [whispering, fearful]) so the visual engine can
 * drive pacing/camera energy from emotion cues while stripping bracketed cues
 * from burned-in viewer subtitles.
 */

export type EmotionEnergy = 'high' | 'calm' | 'tense' | 'intimate' | 'neutral';

export interface ParsedVoiceLine {
  cleanText: string;
  tags: string[];
  energy: EmotionEnergy;
}

const TAG_REGEX = /\[([^\]]+)\]/g;

const HIGH_ENERGY_HINTS = ['excited', 'shouts', 'proud', 'amazed', 'powerful', 'playful', 'urgent', 'optimistic', 'rushed'];
const TENSE_HINTS = ['anxious', 'stressed', 'scared', 'startled', 'frustrated', 'mad', 'critical', 'threatened'];
const INTIMATE_HINTS = ['whispers', 'whispering', 'softly', 'quietly', 'sighs', 'sigh', 'warm', 'curious'];
const CALM_HINTS = ['calm', 'peaceful', 'content', 'thoughtful', 'slowly', 'trusting', 'confident'];

export function classifyEnergy(tags: string[]): EmotionEnergy {
  const joined = tags.join(' ').toLowerCase();
  if (HIGH_ENERGY_HINTS.some((k) => joined.includes(k))) return 'high';
  if (TENSE_HINTS.some((k) => joined.includes(k))) return 'tense';
  if (INTIMATE_HINTS.some((k) => joined.includes(k))) return 'intimate';
  if (CALM_HINTS.some((k) => joined.includes(k))) return 'calm';
  return 'neutral';
}

export function parseVoiceLine(raw: string): ParsedVoiceLine {
  const tags: string[] = [];
  let match: RegExpExecArray | null;
  TAG_REGEX.lastIndex = 0;

  while ((match = TAG_REGEX.exec(raw)) !== null) {
    const parts = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    tags.push(...parts);
  }

  const cleanText = raw.replace(TAG_REGEX, '').replace(/\s{2,}/g, ' ').trim();
  return {
    cleanText,
    tags,
    energy: classifyEnergy(tags),
  };
}
