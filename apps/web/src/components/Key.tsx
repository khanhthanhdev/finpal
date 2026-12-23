const LOOKS = {
  /** A lime marker stroke, for the main point of a section on a light ground. */
  marker: 'marker',
  /** Lime letters, for the same on the blue or the ink ground. */
  lime: 'bg-transparent text-accent',
  /** Heavier ink, for the words that carry a paragraph. */
  strong: 'bg-transparent font-semibold text-ink',
  /** The same in white, on the blue ground. */
  light: 'bg-transparent font-semibold text-paper',
} as const;

/** A sentence of the public page with the words to notice picked out. `phrase` is copied from `text`, so the
 * sentence itself stays whole wherever it is kept; text without the phrase shows plain. */
export function Key({ text, phrase, look = 'strong' }: { text: string; phrase: string; look?: keyof typeof LOOKS }) {
  const at = text.indexOf(phrase);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className={LOOKS[look]}>{phrase}</mark>
      {text.slice(at + phrase.length)}
    </>
  );
}
