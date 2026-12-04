import { foldForSearch } from "@/utils/foldForSearch";

export interface TextSegment {
  text: string;
  hit: boolean;
}

/** One character folded the way the server folds a search (R-1051); "" for a lone mark. */
function foldChar(c: string): string {
  return c
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

/**
 * `text` cut into plain and matched pieces, what was searched marked wherever
 * it appears whole, without regard to case or accents: "hen" marks "Hẹn". The
 * typed words are one phrase, as the server matches them (R-1368): "hen lai"
 * marks "Hẹn lại", not a lone "hẹn". The match runs on a folded copy, where a
 * run of whitespace is one space, and maps back to the original characters,
 * so what is shown keeps its marks and line breaks.
 */
export function highlightMatches(text: string, query: string): TextSegment[] {
  const term = foldForSearch(query);
  if (!term || !text) return [{ text, hit: false }];

  const chars = Array.from(text);
  let folded = "";
  // The original characters each folded one stands for: one, or a whole run of whitespace.
  const owners: { first: number; last: number }[] = [];
  chars.forEach((c, index) => {
    const isSpace = /\s/.test(c);
    if (isSpace && folded.endsWith(" ")) {
      owners[owners.length - 1].last = index;
      return;
    }
    for (const f of isSpace ? " " : foldChar(c)) {
      folded += f;
      owners.push({ first: index, last: index });
    }
  });

  const marked = chars.map(() => false);
  for (let at = folded.indexOf(term); at >= 0; at = folded.indexOf(term, at + 1)) {
    for (let k = at; k < at + term.length; k++) {
      for (let i = owners[k].first; i <= owners[k].last; i++) marked[i] = true;
    }
  }

  const segments: TextSegment[] = [];
  chars.forEach((c, index) => {
    const last = segments.at(-1);
    if (last && last.hit === marked[index]) last.text += c;
    else segments.push({ text: c, hit: marked[index] });
  });
  return segments;
}
