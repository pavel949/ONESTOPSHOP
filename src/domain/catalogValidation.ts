// Shared by local templates, Gemini excerpts and the supplier spreadsheet.
export function catalogIdentity(text: string) {
  return text.normalize('NFKC').replace(/[\u200B\u2060\uFEFF]/gu, '').trim().toLowerCase().replace(/\s+/gu, ' ');
}

export function privateCatalogText(text: string) {
  const normalized = catalogIdentity(text);
  // Phone numbers may use Thai, Arabic or mixed Unicode decimal digits.
  return /(?:@|https?:\/\/|www\.|(?:\p{Nd}[ .()\p{Pd}]*){9}|паспорт\s*(?:no|[:№])|passport\s*(?:no\.?|number|:))/iu.test(normalized)
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd]/u.test(text);
}
