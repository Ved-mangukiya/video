export type SignLocale = 'en' | 'hi';

/** Wall text by film language. Hindi-film signs also carry Gujarati, as real boards in Surat do. */
export const HOSPITAL_SIGNS: Record<SignLocale, Record<'name' | 'reception' | 'wing' | 'silence' | 'waiting', [string, string]>> = {
  en: {
    name: ['TAPI MEMORIAL HOSPITAL', 'MATERNITY & GENERAL WING · SURAT'],
    reception: ['RECEPTION', 'PLEASE REGISTER HERE'],
    wing: ['MATERNITY WING', 'STAFF ONLY BEYOND THIS DOOR'],
    silence: ['SILENCE PLEASE', 'PATIENTS ARE RESTING'],
    waiting: ['WAITING AREA', 'FAMILY MEMBERS'],
  },
  hi: {
    name: ['तापी मेमोरियल अस्पताल', 'તાપી મેમોરિયલ હોસ્પિટલ · સુરત'],
    reception: ['स्वागत कक्ष', 'સ્વાગત કક્ષ'],
    wing: ['प्रसूति विभाग', 'પ્રસૂતિ વિભાગ'],
    silence: ['कृपया शांति रखें', 'કૃપા કરી શાંતિ રાખો'],
    waiting: ['प्रतीक्षा कक्ष', 'પ્રતીક્ષા ખંડ'],
  },
};
