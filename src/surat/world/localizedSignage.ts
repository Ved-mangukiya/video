import * as THREE from 'three';

/** Every written word in the street and the hospital, chosen by one `locale`. All names are invented. */
export type LocaleCode = 'en' | 'hi';
export interface LocalizedText { en: string; /** Hindi. */ hi: string; /** Gujarati, set under the Hindi as on real boards in Surat. */ gu?: string; subScript?: 'hi' | 'gu' | 'bilingual' }
export interface SignPlateConfig { id: string; primary: LocalizedText; secondary?: LocalizedText; bgHex: string; textHex: string; accentHex?: string; /** 0 clean .. 0.35 sun-faded. */ weathering?: number }
export interface RoadDirectionalSignConfig { id: string; topLine: LocalizedText; midLine: LocalizedText; bottomLine?: LocalizedText; arrowDir: 'straight' | 'left' | 'right' | 'fork'; bgHex: string }

const plate = (id: string, en: [string, string?], hi: [string, string?], gu: [string, string?], bgHex: string, textHex: string, accentHex: string, weathering = 0.2): SignPlateConfig => ({
  id, bgHex, textHex, accentHex, weathering, primary: { en: en[0], hi: hi[0], gu: gu[0], subScript: 'gu' }, ...(en[1] ? { secondary: { en: en[1], hi: hi[1] ?? '', gu: gu[1] } } : {}),
});
export const SIGNS = {
  hospital_main_fascia: plate('hospital_main_fascia', ['TAPI MEMORIAL HOSPITAL', 'EMERGENCY & MATERNITY WING'], ['तापी मेमोरियल अस्पताल', 'आपातकालीन एवं प्रसूति विभाग · सूरत'], ['તાપી મેમોરિયલ હોસ્પિટલ'], '#2f4a45', '#e9e5d8', '#b9a46a', 0.12),
  hospital_wing_door_plate: plate('hospital_wing_door_plate', ['RESTRICTED WING · PLEASE WAIT'], ['प्रतिबंधित कक्ष · कृपया प्रतीक्षा करें'], ['પ્રતિબંધિત કક્ષ · કૃપા કરી રાહ જુઓ'], '#39474a', '#e6e3d9', '#b9a46a', 0.05),
  hospital_exit_blade: plate('hospital_exit_blade', ['EXIT'], ['निकास'], ['બહાર'], '#2c5a45', '#e8ece4', '#e8ece4', 0),
  hospital_reception_blade: plate('hospital_reception_blade', ['RECEPTION · ENQUIRY'], ['स्वागत एवं पूछताछ'], ['સ્વાગત અને પૂછપરછ'], '#34545a', '#e8e8e0', '#b9a46a', 0),
  hospital_ambulance_floor: plate('hospital_ambulance_floor', ['AMBULANCE'], ['एम्बुलेंस'], ['એમ્બ્યુલન્સ'], '#4b4d50', '#c7c2b6', '#c7c2b6', 0.3),
  hospital_ward_dir: plate('hospital_ward_dir', ['GENERAL WARD →'], ['सामान्य वार्ड →'], ['જનરલ વોર્ડ →'], '#34545a', '#e8e8e0', '#b9a46a', 0),
  hospital_waiting: plate('hospital_waiting', ['WAITING AREA', 'FAMILY MEMBERS'], ['प्रतीक्षा कक्ष'], ['પ્રતીક્ષા ખંડ'], '#e3e6df', '#24484a', '#8a6f3c', 0),
  hospital_silence: plate('hospital_silence', ['SILENCE PLEASE', 'PATIENTS ARE RESTING'], ['कृपया शांति रखें'], ['કૃપા કરી શાંતિ રાખો'], '#e6e2d4', '#5b2222', '#48524e', 0),
  heritage_house: plate('heritage_house', ['SHETH HOUSE', 'KSHETRAPAL STREET'], ['शेठ हाउस', ''], ['શેઠ હાઉસ · ક્ષેત્રપાલ શેરી'], '#2A332E', '#EAE2D2', '#C2A36B', 0.25),
  shop_chai_arcade: plate('shop_chai_arcade', ['CHAI HOUSE', 'FRESH TEA & SNACKS'], ['चाय घर', 'गरम चाय एवं नाश्ता'], ['ચા હાઉસ · ગરમ ચા અને નાસ્તો'], '#3f2b21', '#efe7d6', '#c89b4b'),
  shop_loom_textiles: plate('shop_loom_textiles', ['LOOM TEXTILES', 'SILK & COTTON FABRICS'], ['लूम वस्त्र', 'सिल्क और कॉटन कपड़ा'], ['લૂમ ટેક્સટાઈલ · સિલ્ક અને કોટન'], '#6d1f2c', '#f3e4c4', '#d8a84e'),
  shop_hardware_paints: plate('shop_hardware_paints', ['HARDWARE & PAINTS', 'PIPES · TOOLS · FITTINGS'], ['हार्डवेयर एवं पेंट्स', ''], ['હાર્ડવેર અને પેઇન્ટ્સ'], '#27476b', '#eee8d8', '#dba23b'),
  shop_medical_chemist: plate('shop_medical_chemist', ['CHEMIST & GENERAL', 'MEDICINES · DAILY NEEDS'], ['केमिस्ट एवं जनरल स्टोर', ''], ['કેમિસ્ટ અને જનરલ સ્ટોર'], '#e3e4dc', '#1c5a3c', '#a9302a'),
  shop_tailor_gali: plate('shop_tailor_gali', ['LADIES & GENTS TAILOR', 'STITCHING · ALTERATION'], ['टेलर एवं सिलाई घर', ''], ['ટેલર અને સિલાઈ ઘર'], '#33383f', '#eadfc8', '#c08f4b'),
  shop_kirana: plate('shop_kirana', ['KIRANA STORES', 'GRAINS · SPICES · DAILY NEEDS'], ['किराना भंडार', ''], ['કરિયાણા ભંડાર'], '#c99a35', '#6f1f1b', '#3b2a1c'),
  shop_sweets: plate('shop_sweets', ['FARSAN & SWEETS', 'FRESH EVERY MORNING'], ['फरसाण और मिठाई', ''], ['ફરસાણ અને મીઠાઈ'], '#2c4a37', '#f1e3bd', '#d99a3c'),
  shop_books: plate('shop_books', ['BOOK DEPOT', 'SCHOOL BOOKS · STATIONERY'], ['पुस्तक भंडार', ''], ['પુસ્તક ભંડાર'], '#ddd3b9', '#22406b', '#a63a2c'),
  shop_footwear: plate('shop_footwear', ['FOOTWEAR', 'SANDALS · SCHOOL SHOES'], ['फुटवेयर', ''], ['ફૂટવેર'], '#8b3a24', '#f0e6cf', '#e0b452'),
} satisfies Record<string, SignPlateConfig>;
export type SignId = keyof typeof SIGNS;

export const ROAD_SIGN_PRIMARY: RoadDirectionalSignConfig = {
  id: 'road_dir_primary', arrowDir: 'fork', bgHex: '#214232',
  topLine: { en: 'RING ROAD  2.4 km', hi: 'रिंग रोड  2.4 km', gu: 'રિંગ રોડ' }, midLine: { en: 'GHOD DOD RD', hi: 'घोड दोड रोड', gu: 'ઘોડદોડ રોડ' }, bottomLine: { en: 'CITY LIGHT  1.8 km', hi: 'सिटी लाइट  1.8 km', gu: 'સિટી લાઇટ' },
};

/** The two lines painted on a board: English name and trade, or Hindi over Gujarati. */
export const signLines = (s: SignPlateConfig, locale: LocaleCode): [string, string] => (locale === 'en' ? [s.primary.en, s.secondary?.en ?? ''] : [s.primary.hi, s.primary.gu ?? s.secondary?.hi ?? '']);

const FACE = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", sans-serif';
const cache = new Map<string, THREE.CanvasTexture>();
/** Largest size at which the text fits the width. */
const fit = (x: CanvasRenderingContext2D, text: string, weight: number, want: number, width: number) => { x.font = `${weight} ${want}px ${FACE}`; const w = x.measureText(text).width; const size = Math.floor(w > width ? (want * width) / w : want); x.font = `${weight} ${size}px ${FACE}`; return size; };

/** Draws one board into a W x H area, keeping the words inside the middle `room`. */
export const paintBoard = (x: CanvasRenderingContext2D, s: SignPlateConfig, locale: LocaleCode, W: number, H: number, room: number, frame: boolean) => {
  const [a, b] = signLines(s, locale), fade = s.weathering ?? 0;
  x.fillStyle = s.bgHex; x.fillRect(0, 0, W, H);
  const sun = x.createLinearGradient(0, 0, 0, H); sun.addColorStop(0, `rgba(240,228,204,${0.55 * fade})`); sun.addColorStop(0.5, 'rgba(240,228,204,0)'); x.fillStyle = sun; x.fillRect(0, 0, W, H);
  if (frame) { x.strokeStyle = s.accentHex ?? s.textHex; x.lineWidth = H * 0.018; x.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); } else { x.fillStyle = s.accentHex ?? s.textHex; x.fillRect(0, H * 0.055, W, H * 0.02); x.fillRect(0, H * 0.925, W, H * 0.02); }
  x.fillStyle = s.textHex; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  // At least 0.24 of the letter size stays free above and 0.28 below.
  const big = b ? 0.36 : 0.44; fit(x, a, 700, H * big, room - H * 0.36); x.fillText(a, W / 2, b ? H * 0.5 : H * 0.63);
  if (b) { x.fillStyle = s.accentHex ?? s.textHex; fit(x, b, 600, H * 0.2, room - H * 0.4); x.fillText(b, W / 2, H * 0.79); }
  // Rust and soot from the bracket bolts.
  for (const q of [0.08, 0.36, 0.64, 0.92]) { const g = x.createLinearGradient(0, H * 0.04, 0, H * 0.55); g.addColorStop(0, `rgba(66,44,28,${1.1 * fade})`); g.addColorStop(1, 'rgba(66,44,28,0)'); x.fillStyle = g; x.fillRect(q * W, H * 0.04, H * 0.035, H * 0.5); }
};

/**
 * Painted board whose picture has exactly the proportions of the panel it goes on, with room above for the Hindi
 * head-line and below for vowel signs. Fonts are bundled and loaded before any scene is drawn.
 */
export const signTexture = (s: SignPlateConfig, locale: LocaleCode, aspect: number, height = 256): THREE.CanvasTexture => {
  const key = [locale, aspect.toFixed(3), height, JSON.stringify(s)].join();
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'), x = c.getContext('2d')!, H = height, W = Math.round(height * aspect);
  c.width = W; c.height = H;
  paintBoard(x, s, locale, W, H, W, true);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(key, t);
  return t;
};

/** Green direction board: three places with arrows and distances. */
export const roadSignTexture = (s: RoadDirectionalSignConfig, locale: LocaleCode): THREE.CanvasTexture => {
  const key = `road,${JSON.stringify(s)},${locale}`;
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'), x = c.getContext('2d')!, W = 1024, H = 590, arrows = s.arrowDir === 'fork' ? ['↑', '←', '→'] : Array(3).fill({ straight: '↑', left: '←', right: '→' }[s.arrowDir]);
  c.width = W; c.height = H;
  x.fillStyle = s.bgHex; x.fillRect(0, 0, W, H); x.strokeStyle = '#ddd9cc'; x.lineWidth = 12; x.beginPath(); x.roundRect(22, 22, W - 44, H - 44, 26); x.stroke();
  x.fillStyle = '#e6e2d6'; x.textBaseline = 'alphabetic';
  [s.topLine, s.midLine, s.bottomLine].forEach((l, i) => {
    if (!l) return;
    const base = 158 + i * 172, [name, km] = l[locale].split('  ');
    x.textAlign = 'left'; x.font = `700 84px ${FACE}`; x.fillText(arrows[i], 62, base);
    if (locale === 'hi' && l.gu) { fit(x, name, 700, 66, 560); x.fillText(name, 176, base - 26); fit(x, l.gu, 600, 46, 560); x.fillText(l.gu, 176, base + 38); } else { fit(x, name, 700, 78, 560); x.fillText(name, 176, base); }
    if (km) { x.textAlign = 'right'; x.font = `700 54px ${FACE}`; x.fillText(km, W - 62, base - 4); }
  });
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(key, t);
  return t;
};
