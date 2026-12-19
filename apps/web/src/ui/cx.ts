/** Joins class names, skipping the falsy ones a condition leaves behind. */
export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');
