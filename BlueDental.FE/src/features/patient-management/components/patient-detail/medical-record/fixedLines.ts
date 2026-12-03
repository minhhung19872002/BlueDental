/**
 * Sheets whose lines are fixed (clinic, 2026-12-01, mẫu 2 drawn as its Word
 * copy: "cố định các dòng luôn (giới hạn cho k qua dòng mới luôn)… người dùng
 * enter để tạo dòng mới cũng không cho"; again the same day: "cái layout phải
 * cố định bất kể… vì số lượng dòng line chấm đã cố định rồi").
 *
 * On every other sheet a blank grows with what is written in it: past its
 * line it goes on to lines of its own (flowLines), Enter adds a line
 * (lineEditing), a paste of several lines adds as many (sheetPaste). On these
 * the sheet stays as printed, whatever is written on it:
 *
 *   - a character that would not fit on the blank's line is not typed — the
 *     blank keeps its height, and the line it sits on keeps its own;
 *   - Enter only moves to the line below, Shift+Enter does nothing;
 *   - a value longer than its line — the record's diagnoses, a paste, a
 *     picked suggestion, a sheet written before the lines were fixed — goes
 *     on to the empty dotted lines the form prints under it, word by word, as
 *     a pen would; what is left when they run out is not written (spillToLines).
 *     The letters stay their size (clinic, 2026-12-01: "font chữ phải giữ
 *     nguyên không được nhỏ size lại, nếu không đủ thì không cho nhập nữa").
 *     No line is ever added.
 *
 * Except the Họ tên blanks of the signers beside "Hồ sơ, phim, ảnh" (clinic,
 * 2026-12-03: "riêng chỗ Họ tên ký tên này thì vẫn cho nhập dài xuống dòng như
 * bình thường"): written long, a name wraps on to the next line in its cell.
 */

const FIXED_SHEET_SELECTOR = '.nfc-tpl[data-form="2"]';
/** Người giao hồ sơ, Bác sỹ điều trị, Người nhận hồ sơ — free of the fixed lines. */
const FREE_BLANK_IDS: ReadonlySet<string> = new Set([
  "outpatient-dental.text.98",
  "outpatient-dental.text.102",
  "outpatient-dental.text.107",
]);
/** A blank, or a line one flowed onto before the lines were fixed. */
const TEXT_BLANK = '[data-field-type="text"]';
const BLOCK_SELECTOR = "p, h1, h2, h3, h4, li, td, th";
/** A line drawn 1.6 lines tall or more holds a second one. */
const SECOND_LINE = 1.6;
/**
 * Room kept at the end of a line, half a letter wide: a value that only just
 * fitted on screen wrapped on paper (2026-12-01, "Nguyễn Huệ, Quận 1, TP.HCM"
 * under Thôn, phố). A figure space: never a place to break, and it does not
 * hang past the line as an ordinary space does.
 */
const SLACK = "\u2007";

/** A row of boxes holds exactly a character to a box: no slack there. */
function slackFor(blank: Element): string {
  return blank.hasAttribute("data-boxes") ? "" : SLACK;
}

/** Whether the sheet in `doc` is one whose lines are fixed. */
export function hasFixedLines(doc: Document): boolean {
  return doc.querySelector(FIXED_SHEET_SELECTOR) !== null;
}

/** Whether `blank` is held to its line: on a fixed sheet, and not one of its free blanks. */
export function isFixedBlank(blank: Element): boolean {
  const id = blank.getAttribute("data-medical-record-field") ?? blank.getAttribute("data-flow-of") ?? "";
  return blank.closest(FIXED_SHEET_SELECTOR) !== null && !FREE_BLANK_IDS.has(id);
}

interface Size {
  blank: number;
  block: number;
}

function sizeOf(blank: Element): Size {
  const block = blank.parentElement?.closest(BLOCK_SELECTOR) ?? blank;
  return { blank: blank.getBoundingClientRect().height, block: block.getBoundingClientRect().height };
}

function grew(from: Size, to: Size): boolean {
  return to.blank > from.blank + 0.5 || to.block > from.block + 0.5;
}

/** Whether the blank's text sits on one line of its own type. */
function onOneLine(blank: HTMLElement): boolean {
  if ((blank.textContent ?? "").includes("\n")) return false;
  const style = blank.ownerDocument.defaultView?.getComputedStyle(blank);
  const fontSize = parseFloat(style?.fontSize ?? "") || 16;
  const lineHeight = parseFloat(style?.lineHeight ?? "") || fontSize * 1.2;
  const slack = blank.ownerDocument.createTextNode(slackFor(blank));
  blank.append(slack);
  const height = blank.getBoundingClientRect().height;
  slack.remove();
  return height < lineHeight * SECOND_LINE;
}

/**
 * Cuts what the sheet wrote into `blank` back to what its line holds: the
 * longest start of it that stays on one line. Line breaks become spaces.
 */
export function keepToLine(blank: HTMLElement) {
  if (onOneLine(blank)) return;
  const text = (blank.textContent ?? "").replace(/\n/g, " ");
  blank.textContent = text;
  if (onOneLine(blank)) return;
  let fits = 0;
  let over = text.length;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    blank.textContent = text.slice(0, middle);
    if (onOneLine(blank)) fits = middle;
    else over = middle;
  }
  blank.textContent = text.slice(0, fits);
}

const LINE_BREAK = String.fromCharCode(10);

/** The empty dotted line the form prints right under `blank`'s line, if there is one. */
function emptyLineBelow(blank: Element): HTMLElement | null {
  const next = blank.closest("p, h1, h2, h3, h4, li")?.nextElementSibling;
  if (!next?.matches("p")) return null;
  const fields = next.querySelectorAll<HTMLElement>("[data-medical-record-field]");
  if (fields.length !== 1 || !fields[0].matches(TEXT_BLANK)) return null;
  return (next.textContent ?? "").trim() === "" ? fields[0] : null;
}

/**
 * Writes as much of `text` on the blank's line as it holds, whole words, and
 * returns what is left. A single word too long for the line is cut by
 * letters, and goes on on the next.
 */
function fillLine(blank: HTMLElement, text: string): string {
  blank.textContent = text;
  if (onOneLine(blank)) return "";
  // Cut, it keeps the width it had written long — its cap (capBlanks) — so what follows on its line stays put.
  if (blank.style.maxWidth) blank.style.setProperty("min-width", blank.style.maxWidth, "important");
  const words = text.split(" ");
  let fits = 0;
  let over = words.length;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    blank.textContent = words.slice(0, middle).join(" ");
    if (onOneLine(blank)) fits = middle;
    else over = middle;
  }
  if (fits > 0) {
    blank.textContent = words.slice(0, fits).join(" ");
    return words.slice(fits).join(" ");
  }
  blank.textContent = text;
  keepToLine(blank);
  return text.slice((blank.textContent ?? "").length);
}

/**
 * Keeps the blank's value on the lines the form prints for it: its own line,
 * then each empty dotted line under it, word by word — a line break in the
 * value starts the next line. With no empty line left, the rest goes on at
 * the end of the last line written, as much as it holds; what does not fit
 * is not written — the letters keep their size.
 */
export function spillToLines(field: HTMLElement) {
  let rest = field.textContent ?? "";
  let line: HTMLElement | null = field;
  let last = field;
  while (line && rest) {
    const lineEnd = rest.indexOf(LINE_BREAK);
    const left = fillLine(line, lineEnd >= 0 ? rest.slice(0, lineEnd) : rest);
    const after = lineEnd >= 0 ? rest.slice(lineEnd + 1) : "";
    rest = [left, after].filter(Boolean).join(LINE_BREAK);
    last = line;
    line = rest ? emptyLineBelow(line) : null;
  }
  if (!rest) return;
  const written = last.textContent ?? "";
  if (onOneLine(last)) fillLine(last, [written, rest.split(LINE_BREAK).join(" ")].filter(Boolean).join(" "));
}

/**
 * Lays a fixed sheet's values on its lines as it opens: every value longer
 * than its line goes on to the empty lines under it (spillToLines). Run once
 * the blanks are capped (capBlanks), in place of flowLongBlanks; the print
 * copy is cloned from the sheet, so it carries this.
 */
export function fitWrittenToLines(doc: Document) {
  if (!hasFixedLines(doc)) return;
  doc.querySelectorAll<HTMLElement>(`[data-medical-record-field]${TEXT_BLANK}`).forEach((blank) => {
    if (!isFixedBlank(blank) || blank.hasAttribute("data-boxes") || !(blank.textContent ?? "").trim() || onOneLine(blank)) return;
    spillToLines(blank);
  });
}

/**
 * Whether `text` put in at `node`/`offset` would leave the blank and its line
 * as tall as they are. Tried in the page and taken out again before the
 * browser writes anything: inserting and deleting at the same place leaves
 * the caret where it was.
 */
function fitsAt(blank: Element, node: Node, offset: number, text: string): boolean {
  const before = sizeOf(blank);
  let after: Size;
  // With the slack after it: what only just fits on screen can wrap on paper.
  const tried = `${text}${slackFor(blank)}`;
  if (node.nodeType === Node.TEXT_NODE) {
    const textNode = node as Text;
    textNode.insertData(offset, tried);
    after = sizeOf(blank);
    textNode.deleteData(offset, tried.length);
  } else {
    const trial = blank.ownerDocument.createTextNode(tried);
    node.insertBefore(trial, node.childNodes[offset] ?? null);
    after = sizeOf(blank);
    trial.remove();
  }
  return !grew(before, after);
}

function caretOffset(blank: Element): number {
  const selection = blank.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0) return (blank.textContent ?? "").length;
  const range = selection.getRangeAt(0);
  if (!blank.contains(range.startContainer)) return (blank.textContent ?? "").length;
  const before = blank.ownerDocument.createRange();
  before.setStart(blank, 0);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().length;
}

function placeCaret(blank: HTMLElement, offset: number) {
  const text = blank.firstChild;
  const selection = blank.ownerDocument.getSelection();
  if (!selection) return;
  if (text?.nodeType === Node.TEXT_NODE) selection.collapse(text, Math.min(offset, text.textContent?.length ?? 0));
  else selection.collapse(blank, 0);
}

interface Written {
  blank: HTMLElement;
  text: string;
  caret: number;
  size: Size;
}

function writtenIn(blank: HTMLElement): Written {
  return { blank, text: blank.textContent ?? "", caret: caretOffset(blank), size: sizeOf(blank) };
}

/** Puts back what the blank held when it ran on to another line, and says so to whoever collects the sheet. */
function takeBack(written: Written | null): boolean {
  if (!written?.blank.isConnected || !grew(written.size, sizeOf(written.blank))) return false;
  written.blank.textContent = written.text;
  placeCaret(written.blank, written.caret);
  return true;
}

function blankOf(target: Node): HTMLElement | null {
  const element = target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
  return element?.closest<HTMLElement>(TEXT_BLANK) ?? null;
}

/** Where the browser is about to write: the event's own range, else the caret. */
function insertionPoint(event: InputEvent): { node: Node; offset: number; collapsed: boolean } | null {
  const [target] = event.getTargetRanges();
  if (target) return { node: target.startContainer, offset: target.startOffset, collapsed: target.collapsed };
  const selection = (event.target as Node | null)?.ownerDocument?.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return { node: range.startContainer, offset: range.startOffset, collapsed: range.collapsed };
}

/**
 * Holds a fixed sheet's blanks to their lines while it is written on, and
 * returns the call that lets go. `instanceof Node` is safe here: the events
 * come from the sheet's own document, whose window the check runs in.
 */
export function attachFixedLines(doc: Document): () => void {
  const view = doc.defaultView;
  if (!view) return () => undefined;
  const isNode = (target: EventTarget | null): target is Node => target instanceof view.Node;
  const blankAt = (target: EventTarget | null) => (isNode(target) ? blankOf(target) : null);

  /** What a blank held before a write whose size could not be told in advance. */
  let pending: Written | null = null;
  let composing: Written | null = null;
  /**
   * The blank that last refused a character: full until something in it is
   * taken away. Without it a narrower letter, or a space, still fitted after a
   * wider one was refused, and the line ended in scraps of what was typed.
   */
  let full: HTMLElement | null = null;

  const onBeforeInput = (event: InputEvent) => {
    const blank = blankAt(event.target);
    if (!blank) return;
    if (event.inputType === "insertLineBreak" || event.inputType === "insertParagraph") {
      event.preventDefault();
      return;
    }
    // A free blank wraps on to the next line as on any other sheet; Enter still adds no line.
    if (!isFixedBlank(blank)) return;
    if (!event.inputType.startsWith("insert")) {
      if (event.inputType.startsWith("delete")) full = null;
      return;
    }
    if (event.inputType === "insertCompositionText") return;

    const text = event.data ?? event.dataTransfer?.getData("text/plain") ?? null;
    const at = insertionPoint(event);
    if (event.cancelable && text !== null && at?.collapsed && blank.contains(at.node)) {
      if (full === blank || !fitsAt(blank, at.node, at.offset, text)) {
        full = blank;
        event.preventDefault();
      }
      return;
    }
    // Over a selection, or with nothing to try: looked at once it is in.
    pending = writtenIn(blank);
  };

  const onInput = (event: Event) => {
    if ((event as InputEvent).isComposing) return;
    const written = pending;
    pending = null;
    takeBack(written);
  };

  const onCompositionStart = (event: CompositionEvent) => {
    const blank = blankAt(event.target);
    composing = blank && isFixedBlank(blank) ? writtenIn(blank) : null;
  };

  // A word typed through an input method is in before anything can be refused.
  const onCompositionEnd = () => {
    const written = composing;
    composing = null;
    if (takeBack(written)) written?.blank.dispatchEvent(new view.Event("input", { bubbles: true }));
  };

  doc.addEventListener("beforeinput", onBeforeInput, true);
  doc.addEventListener("input", onInput, true);
  doc.addEventListener("compositionstart", onCompositionStart, true);
  doc.addEventListener("compositionend", onCompositionEnd, true);
  return () => {
    doc.removeEventListener("beforeinput", onBeforeInput, true);
    doc.removeEventListener("input", onInput, true);
    doc.removeEventListener("compositionstart", onCompositionStart, true);
    doc.removeEventListener("compositionend", onCompositionEnd, true);
  };
}
