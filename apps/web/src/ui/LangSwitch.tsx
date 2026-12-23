import { setLang, tr } from '../lang';
import { Button } from './Button';

/** Switches the interface between Vietnamese and English; it names the language it switches to. */
export function LangSwitch({ className }: { className?: string }) {
  const next = tr('en', 'vi');
  const label = tr('Switch to English', 'Chuyển sang tiếng Việt');
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setLang(next)}
      title={label}
      aria-label={label}
      lang={next}
      className={className}
    >
      <span className="text-caption font-medium">{next.toUpperCase()}</span>
    </Button>
  );
}
