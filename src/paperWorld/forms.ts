import data from '../../config/paper_forms.example.json';

/** `hi` prints Hindi with Gujarati under it, as on real bilingual forms; `gu` turns that round. */
export type PaperLocale = 'en' | 'hi' | 'gu';
/** The film is in Hindi and Gujarati; English may be left out. */
export interface L10n { en?: string; hi: string; gu: string }
export type FieldValue = L10n | string;
export interface FormField { label: L10n; value?: FieldValue; span?: number }
export type FormBeside = 'photo' | 'seal' | 'plan';
export type FormBlock =
  | { type: 'fields'; rows: FormField[][]; beside?: FormBeside }
  | { type: 'grid'; head: L10n[]; rows: FieldValue[][]; /** Total number of ruled lines, empty ones included. */ ruled?: number }
  | { type: 'para'; text: L10n; beside?: FormBeside }
  | { type: 'cite'; text: L10n; name?: L10n; after?: L10n }
  | { type: 'checks'; items: L10n[] }
  | { type: 'index'; items: L10n[] }
  | { type: 'signs'; items: L10n[] }
  | { type: 'tear' };
export type StockName = 'cream' | 'buff' | 'ivory' | 'ledger' | 'green' | 'blue' | 'carbon';
export type SealKind = 'waves' | 'squares' | 'hex' | 'diamond' | 'triangles';
export type InkName = 'violet' | 'indigo' | 'red';
export interface PaperForm {
  id: string; title: L10n; sub: L10n; serial: string;
  /** Width and height in metres. */
  size: [number, number];
  stock: StockName; ink: string; seal: SealKind;
  /** Words of the rubber stamp. */
  legend: L10n;
  /** Where the stamp lands: across and up the sheet, 0..1. */
  stamp: { ink: InkName; at: [number, number]; turn: number };
  /** Fold lines, down and across the sheet, 0..1. */
  creases: { h: number[]; v: number[] };
  /** 0 fresh .. 1 handled for decades. */
  wear: number;
  border?: boolean; sticker?: boolean;
  blocks: FormBlock[];
}
export type PaperWords = Record<'photo' | 'seal' | 'plan' | 'file' | 'duty' | 'register', L10n>;
export interface PaperFormsFile { note: string; office: L10n; specimen: L10n; words: PaperWords; stageForms: string[]; stageFormById: Record<string, string>; forms: PaperForm[] }

const STOCKS: readonly StockName[] = ['cream', 'buff', 'ivory', 'ledger', 'green', 'blue', 'carbon'];
const SEALS: readonly SealKind[] = ['waves', 'squares', 'hex', 'diamond', 'triangles'];
const INKS: readonly InkName[] = ['violet', 'indigo', 'red'], BESIDES: readonly FormBeside[] = ['photo', 'seal', 'plan'];
const BLOCKS: ReadonlyArray<FormBlock['type']> = ['fields', 'grid', 'para', 'cite', 'checks', 'index', 'signs', 'tear'];

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown) => typeof v === 'string' || (isMap(v) && 'hi' in v);
const isNumbers = (v: unknown, n?: number): v is number[] => Array.isArray(v) && (n === undefined || v.length === n) && v.every((x) => typeof x === 'number' && Number.isFinite(x));
/** Lists that every kind of block needs, so a slip in a client's file gives a sentence and not a crash. */
const NEEDS: Partial<Record<FormBlock['type'], string[]>> = { fields: ['rows'], grid: ['head', 'rows'], checks: ['items'], index: ['items'], signs: ['items'] };

/** Every problem in a forms file, in words. An empty list means it can be used. */
export const checkForms = (file: PaperFormsFile): string[] => {
  const bad: string[] = [];
  // Labels are found by shape: an object with any language key is a label. The film needs Hindi and Gujarati; English may stay out.
  const walk = (v: unknown, at: string): void => {
    if (typeof v === 'string') { if (/(^|\D)(19|20)\d\d(\D|$)/.test(v)) bad.push(`${at}: "${v}" looks like a year; the film must not carry one.`); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${at}[${i}]`)); return; }
    if (!isMap(v)) return;
    if ('en' in v || 'hi' in v || 'gu' in v) for (const k of ['hi', 'gu']) if (typeof v[k] !== 'string' || !v[k]) bad.push(`${at}: the "${k}" text is missing.`);
    for (const [k, x] of Object.entries(v)) walk(x, at ? `${at}.${k}` : k);
  };
  if (!isMap(file) || !Array.isArray(file.forms) || !file.forms.length || !file.forms.every(isMap)) return ['forms: has to be a list with at least one form.'];
  if (!Array.isArray(file.stageForms) || !isMap(file.stageFormById)) return ['stageForms has to be a list of form ids, and stageFormById has to look like { "stage-id": "form_id" }.'];
  walk({ ...file, note: '' }, '');
  const ids = new Set(file.forms.map((f) => f.id));
  if (ids.size !== file.forms.length) bad.push('forms: two forms share an id.');
  if (!file.stageForms.length) bad.push('stageForms: name at least one form.');
  for (const id of [...file.stageForms, ...Object.values(file.stageFormById)]) if (!ids.has(id)) bad.push(`stageForms: there is no form "${id}".`);
  file.forms.forEach((f, i) => {
    const at = typeof f.id === 'string' && f.id ? f.id : `forms[${i}]`, need = (ok: boolean, what: string) => { if (!ok) bad.push(`${at}: ${what}`); };
    need(typeof f.id === 'string' && !!f.id, 'needs an "id".');
    for (const k of ['title', 'sub', 'legend'] as const) need(isText(f[k]), `needs a "${k}".`);
    need(typeof f.serial === 'string', 'needs a "serial", like "B-0000-01".');
    need(typeof f.ink === 'string' && /^#[0-9a-f]{6}$/i.test(f.ink), '"ink" is the print colour, like "#3b3a5c".');
    need(STOCKS.includes(f.stock), `unknown paper "${f.stock}". Choose one of: ${STOCKS.join(', ')}.`);
    need(SEALS.includes(f.seal), `unknown seal "${f.seal}". Choose one of: ${SEALS.join(', ')}.`);
    need(isNumbers(f.size, 2) && f.size.every((n) => n > 0.05 && n < 0.6), 'size is in metres, like [0.21, 0.297].');
    need(isMap(f.stamp) && INKS.includes(f.stamp.ink) && isNumbers(f.stamp.at, 2) && f.stamp.at.every((n) => n >= 0 && n <= 1) && Number.isFinite(f.stamp.turn), `stamp needs an ink (${INKS.join(', ')}), a place from 0 to 1 and a turn, like { "ink": "violet", "at": [0.7, 0.2], "turn": -0.1 }.`);
    need(isMap(f.creases) && isNumbers(f.creases.h) && isNumbers(f.creases.v), 'creases needs two lists, like { "h": [0.5], "v": [] }.');
    need(typeof f.wear === 'number' && f.wear >= 0 && f.wear <= 1, 'wear goes from 0 to 1.');
    if (!Array.isArray(f.blocks)) return need(false, 'needs a list of "blocks".');
    f.blocks.forEach((b, k) => {
      if (!isMap(b) || !BLOCKS.includes(b.type)) return need(false, `blocks[${k}]: unknown block "${isMap(b) ? b.type : b}". Choose one of: ${BLOCKS.join(', ')}.`);
      const v = b as Record<string, unknown>;
      for (const key of NEEDS[b.type] ?? []) need(Array.isArray(v[key]) && (key !== 'rows' || (v[key] as unknown[]).every(Array.isArray)), `blocks[${k}] (${b.type}) needs a list "${key}".`);
      if (b.type === 'para' || b.type === 'cite') need(isText(b.text), `blocks[${k}] (${b.type}) needs a "text".`);
      if ('beside' in v && v.beside !== undefined) need(BESIDES.includes(v.beside as FormBeside), `blocks[${k}]: "beside" is one of: ${BESIDES.join(', ')}.`);
    });
  });
  return bad;
};

/** Checks a forms file and returns it typed. */
export const loadForms = (raw: unknown): PaperFormsFile => {
  const file = raw as PaperFormsFile, bad = checkForms(file);
  if (bad.length) throw new Error(`Paper forms file:\n- ${bad.join('\n- ')}`);
  return file;
};
export const PAPER = loadForms(data);

/** `paperForms` of a film config. Same shape as the example file; whatever is left out comes from the example. */
export type PaperFormsInput = Partial<Omit<PaperFormsFile, 'words' | 'forms'>> & { words?: Partial<PaperWords>; forms?: PaperForm[] };
const complete = (input: PaperFormsInput): PaperFormsFile => ({
  ...PAPER, ...input, words: { ...PAPER.words, ...input.words },
  // Own forms bring their own order; without a list they are used in the order they are written.
  stageForms: input.stageForms ?? (Array.isArray(input.forms) ? input.forms.map((f) => f?.id) : PAPER.stageForms), stageFormById: input.stageFormById ?? {},
});
/** Problems in the `paperForms` of a film config, for the config checker. Nothing given is fine. */
export const paperFormsProblems = (input: unknown): string[] => (input === undefined ? [] : isMap(input) ? checkForms(complete(input as PaperFormsInput)) : ['has to look like config/paper_forms.example.json.']);
const loaded = new WeakMap<object, PaperFormsFile>(), byText = new Map<string, PaperFormsFile>();
/** The forms a film uses: its own `paperForms`, or the example. The same words always give the same object, so textures are drawn once. */
export const formsFromConfig = (input?: PaperFormsInput): PaperFormsFile => {
  if (!input) return PAPER;
  let file = loaded.get(input); if (file) return file;
  const key = JSON.stringify(input); file = byText.get(key) ?? loadForms(complete(input)); byText.set(key, file); loaded.set(input, file); return file;
};
const numbers = new WeakMap<PaperFormsFile, number>([[PAPER, 0]]); let next = 1;
/** Short name of a forms file for texture stores. */
export const fileKey = (file: PaperFormsFile): number => { let n = numbers.get(file); if (n === undefined) { n = next++; numbers.set(file, n); } return n; };

export const formById = (id: string, file = PAPER): PaperForm => {
  const f = file.forms.find((x) => x.id === id);
  if (!f) throw new Error(`There is no paper form "${id}". Known: ${file.forms.map((x) => x.id).join(', ')}.`);
  return f;
};
/** The form that belongs to a stage. The list is read round and round, so the number of stages is free. */
export const formForStage = (index: number, stageId?: string, file = PAPER): PaperForm => {
  const n = file.stageForms.length;
  return formById((stageId && file.stageFormById[stageId]) || file.stageForms[((Math.floor(index) % n) + n) % n], file);
};
export const formsForStages = (stages: ReadonlyArray<{ id?: string }>, file = PAPER) => stages.map((s, i) => formForStage(i, s.id, file));

/** The main words, and the second script that goes under them ('' in English). */
export const words = (l: FieldValue, locale: PaperLocale): [string, string] => (typeof l === 'string' ? [l, ''] : locale === 'en' ? [l.en ?? l.hi, ''] : locale === 'hi' ? [l.hi, l.gu] : [l.gu, l.hi]);
