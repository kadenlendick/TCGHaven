import type { ParsedNumber } from "./types";

const STOP = new Set([
  "basic",
  "stage",
  "stage1",
  "stage2",
  "hp",
  "ex",
  "v",
  "vmax",
  "vstar",
  "gx",
  "evolves",
  "from",
  "trainer",
  "item",
  "supporter",
  "energy",
  "pokemon",
  "pokémon",
  "tool",
  "stadium",
  "tera",
]);

export function normalizeDigits(text: string) {
  return text.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");
}

function stripLeadingZeros(value: string) {
  return value.replace(/^0+(?=\d)/, "");
}

// The bottom of a card has "©1995, 96, 98, 99 ..." and the collector number
// sits in a corner. Digit-only OCR drops the commas and can glue "99" + "4/102"
// into "994/102". Only keep a fraction whose numerator is its own token.
function gluedCopyright(numerator: string, total: number) {
  const glued = /^(95|96|98|99)(\d{1,2})$/.exec(numerator);
  if (!glued) return false;
  const rest = Number(glued[2]);
  return rest >= 1 && rest <= total && Number(numerator) > total;
}

function precededByCopyright(text: string, index: number) {
  const before = text.slice(Math.max(0, index - 48), index);
  if (/(?:©|\(c\))/i.test(before) && /\d[\d\s,./-]*$/.test(before)) return false;
  return /(?:19|20)\d{2}(?:\s*[,./-]?\s*\d{2,4})*\s*[,./-]?\s*$/.test(before);
}

export function stripCopyright(text: string) {
  return normalizeDigits(text)
    .replace(/©|\(c\)/gi, " ")
    .replace(/\b(?:19|20)\d{2}(?:\s*[,./-]?\s*\d{2,4}){1,12}\b/g, " ");
}

type Hit = ParsedNumber & { edge: boolean; index: number };

// Accept 4/102, 186/165. Reject a numerator that swallowed the copyright years.
export function parseCardNumbers(text: string): ParsedNumber[] {
  const normalized = normalizeDigits(text);
  const cleaned = stripCopyright(normalized);
  const sources = [cleaned, normalized];
  const hits: Hit[] = [];
  const seen = new Set<string>();

  for (const source of sources) {
    const re = /(?:^|[^\d])(\d{1,3})[ \t]*[/⁄][ \t]*(\d{2,3})(?=$|[^\d])/gm;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source))) {
      const number = stripLeadingZeros(match[1]);
      const totalRaw = stripLeadingZeros(match[2]);
      const total = Number(totalRaw);
      if (total < 10) continue;
      if (gluedCopyright(number, total)) continue;
      const digitAt = match.index + match[0].search(/\d/);
      if (source === normalized && precededByCopyright(source, digitAt) && Number(number) > total) {
        continue;
      }
      const key = `${number}/${totalRaw}`;
      if (seen.has(key)) continue;
      const lineStart = source.lastIndexOf("\n", match.index) + 1;
      const lineEnd = source.indexOf("\n", match.index);
      const line = source.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim();
      const edge = line.startsWith(match[1]) || line.endsWith(match[2]) || line === `${match[1]}/${match[2]}`;
      seen.add(key);
      hits.push({ number, total: totalRaw, edge, index: match.index });
    }
  }

  hits.sort((a, b) => Number(b.edge) - Number(a.edge) || a.index - b.index);
  return hits.map(({ number, total }) => ({ number, total }));
}

// Denominator is still useful when the numerator got corrupted (994/102 -> 102).
export function parseSetTotals(text: string): string[] {
  const normalized = normalizeDigits(text);
  const totals = new Set<string>();
  const re = /\d{1,4}\s*[/⁄]\s*(\d{2,3})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(normalized))) {
    const total = stripLeadingZeros(match[1]);
    if (Number(total) >= 10) totals.add(total);
  }
  return [...totals];
}

export function pickNameLine(text: string) {
  return text
    .replace(/[^A-Za-zÀ-ÿ'’.\- ]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !STOP.has(word.toLowerCase()))
    .sort((a, b) => b.length - a.length)
    .slice(0, 3)
    .join(" ");
}

export function fold(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const saved = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = saved;
    }
  }
  return row[b.length];
}

export function nameScore(cardName: string, ocrText: string) {
  const first = fold(cardName.split(" ")[0] ?? "");
  if (!first) return 0;
  if (fold(ocrText).includes(first)) return 1;
  const tokens = ocrText
    .split(/\s+/)
    .map(fold)
    .filter((token) => token.length >= 3);
  let best = 0;
  for (const token of tokens) {
    const distance = editDistance(first, token.slice(0, first.length + 2));
    best = Math.max(best, 1 - distance / Math.max(first.length, 1));
  }
  return Math.max(0, best);
}
