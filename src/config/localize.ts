import type { LocalizedString, VideoLocale } from '../types';

/** The text for one film. Gujarati without a text of its own uses the Hindi one; nothing ever falls back to English. "" when there is none. */
export const localize = (text: LocalizedString | undefined, locale: VideoLocale): string => (typeof text === 'string' ? text : text?.[locale] ?? (locale === 'gu' ? text?.hi : undefined) ?? '').trim();
