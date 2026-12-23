import { useEffect, useRef, useState } from 'react';

/** Which child of `ref` is at the middle of the screen, counted from 0. Before the first and after the last it
 * keeps the one it saw last. `setStep` is for a choice made without scrolling. */
export function useScrollStep<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const items = [...(ref.current?.children ?? [])];
    // The margins shrink the screen to a line across its middle.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setStep(items.indexOf(entry.target));
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  }, []);
  return { ref, step, setStep };
}
