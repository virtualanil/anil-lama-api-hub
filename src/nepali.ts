/**
 * Legacy Preeti font encoding is a font-specific keyboard mapping, not Unicode transliteration.
 * This deliberately small starter table covers common characters only. Expand and verify it
 * against licensed/reference Preeti mapping tables before advertising full compatibility.
 */
const PREETI_TO_UNICODE: Record<string, string> = {
  'g': 'ग', 'G': 'घ', 'c': 'च', 'C': 'छ', 'ज': 'ज', 'J': 'झ', 'ट': 'ट', 'ठ': 'ठ',
  'ड': 'ड', 'ढ': 'ढ', 'ण': 'ण', 't': 'त', 'T': 'थ', 'd': 'द', 'D': 'ध', 'n': 'न',
  'p': 'प', 'P': 'फ', 'b': 'ब', 'B': 'भ', 'm': 'म', 'y': 'य', 'r': 'र', 'l': 'ल',
  'v': 'व', 'S': 'श', 'ष': 'ष', 's': 'स', 'h': 'ह', 'k': 'क', 'K': 'ख', 'w': 'व',
  'a': 'ब', 'i': 'ि', 'I': 'ी', 'u': 'ु', 'U': 'ू', 'e': 'े', 'ै': 'ै', 'o': 'ो',
  'ौ': 'ौ', 'ं': 'ं', 'ः': 'ः', '्': '्', ' ': ' ', '\n': '\n', '\t': '\t',
  '0': '०', '1': '१', '2': '२', '3': '३', '4': '४', '5': '५', '6': '६', '7': '७', '8': '८', '9': '९'
};
const UNICODE_TO_PREETI: Record<string, string> = Object.fromEntries(
  Object.entries(PREETI_TO_UNICODE).map(([legacy, unicode]) => [unicode, legacy])
);

export function preetiToUnicode(input: string) {
  const chars = [...input];
  const output = chars.map((ch) => PREETI_TO_UNICODE[ch] ?? ch).join('');
  return { text: output, complete: false, warning: 'Starter mapping only. This is not a complete or certified Preeti conversion table; verify output before production use.' };
}

export function unicodeToPreeti(input: string) {
  const chars = [...input];
  const output = chars.map((ch) => UNICODE_TO_PREETI[ch] ?? ch).join('');
  return { text: output, complete: false, warning: 'Starter mapping only. Complex conjuncts, matra reordering and many glyph mappings are not yet covered.' };
}
