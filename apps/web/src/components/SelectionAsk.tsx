import { type RefObject, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../lang';
import { useUi } from '../store';
import { buttonClass } from '../ui/Button';

// What one passage may hold; the API refuses longer text or more ids.
const MAX_TEXT = 1500;
const MAX_IDS = 20;
const EVIDENCE_ID = /EV-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;

type Picked = { text: string; evidenceIds: string[]; top: number; left: number; dialog: HTMLDialogElement | null };

/** The evidence ids a selection shows: in its text, and on the evidence chips it covers or sits in, whose
 * title names their id. An id the selection cuts short is sent anyway; the API drops ids the case lacks. */
function evidenceIn(range: Range, text: string): string[] {
  const titles: string[] = [];
  const fragment = range.cloneContents();
  for (const el of fragment.querySelectorAll('[title*="EV-"]')) titles.push(el.getAttribute('title') ?? '');
  for (const node of [range.startContainer, range.endContainer]) {
    const el = node instanceof Element ? node : node.parentElement;
    titles.push(el?.closest('[title*="EV-"]')?.getAttribute('title') ?? '');
  }
  const ids = [...titles, text].flatMap((s) => s.match(EVIDENCE_ID) ?? []);
  return [...new Set(ids)].slice(0, MAX_IDS);
}

/** A button over text the RM selects inside `within`, which adds it to the next question to the assistant. */
export function SelectionAsk({
  smeId,
  within,
  onAdd,
}: {
  smeId: string;
  within: RefObject<HTMLElement | null>;
  onAdd: () => void;
}) {
  const addPassage = useUi((s) => s.addPassage);
  const [picked, setPicked] = useState<Picked | null>(null);

  useEffect(() => {
    const read = () => {
      const selection = window.getSelection();
      const active = document.activeElement;
      // Text selected in a field is the RM's own, not the page's.
      const inField =
        (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
        active.selectionStart !== active.selectionEnd;
      if (!selection || selection.isCollapsed || selection.rangeCount === 0 || inField) return setPicked(null);
      const range = selection.getRangeAt(0);
      const text = selection.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 2 || !within.current?.contains(range.commonAncestorContainer)) return setPicked(null);
      const rect = range.getBoundingClientRect();
      const node = range.commonAncestorContainer;
      setPicked({
        text: text.slice(0, MAX_TEXT),
        evidenceIds: evidenceIn(range, text),
        dialog: (node instanceof Element ? node : node.parentElement)?.closest('dialog') ?? null,
        // Above the selection, or below it when it starts near the top of the window.
        top: rect.top > 56 ? rect.top - 44 : rect.bottom + 8,
        left: Math.min(Math.max(rect.left + rect.width / 2, 120), window.innerWidth - 120),
      });
    };
    const clear = () => setPicked(null);
    const onSelectionChange = () => {
      if (window.getSelection()?.isCollapsed) clear();
    };
    document.addEventListener('mouseup', read);
    document.addEventListener('keyup', read);
    document.addEventListener('selectionchange', onSelectionChange);
    // The button is placed in the window, so it would drift from the text as the page scrolls.
    window.addEventListener('scroll', clear, true);
    return () => {
      document.removeEventListener('mouseup', read);
      document.removeEventListener('keyup', read);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', clear, true);
    };
  }, [within]);

  if (!picked) return null;
  const button = (
    <button
      type="button"
      // Keep the selection while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        addPassage(smeId, { text: picked.text, evidence_ids: picked.evidenceIds });
        window.getSelection()?.removeAllRanges();
        setPicked(null);
        picked.dialog?.close(); // the assistant opens on the page, which a modal dialog covers
        onAdd();
      }}
      style={{ top: picked.top, left: picked.left }}
      className={`${buttonClass({ variant: 'primary', size: 'sm' })} fixed z-50 -translate-x-1/2 shadow-float`}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
        <path d="M8 1.5l1.4 3.6 3.6 1.4-3.6 1.4L8 11.5 6.6 7.9 3 6.5l3.6-1.4L8 1.5z" />
      </svg>
      {tr('Hỏi về đoạn này', 'Ask about this')}
      {picked.evidenceIds.length > 0 && (
        <span className="text-[10px] opacity-70">
          · {picked.evidenceIds.length}{' '}
          {tr('căn cứ', picked.evidenceIds.length === 1 ? 'evidence item' : 'evidence items')}
        </span>
      )}
    </button>
  );
  // A modal dialog makes everything outside it inert, so over a selection in one the button goes inside it.
  return picked.dialog ? createPortal(button, picked.dialog) : button;
}
