/**
 * Bereitet Text für die Anzeige in Versalien (CSS `text-transform: uppercase`) vor.
 *
 * Browser wandeln „ß“ beim Großschreiben in „SS“ um. Das große Eszett „ẞ“ bleibt
 * dagegen erhalten, und Kleinbuchstaben übernimmt weiterhin das CSS. Nur für Text
 * verwenden, der tatsächlich in Versalien dargestellt wird.
 */
export function versal(text: string): string {
  return text.replace(/ß/g, "ẞ");
}
