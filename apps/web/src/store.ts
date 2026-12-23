import type { Passage } from '@h4b/api-client';
import { create } from 'zustand';

// At most this many selected passages go with one question; the API refuses more.
const MAX_PASSAGES = 5;

export type ChatRect = { x: number; y: number; w: number; h: number };

// UI-only state. The case's workflow state and the user's role always come from the API.
type UiState = {
  evidenceId: string | null;
  openEvidence: (id: string) => void;
  closeEvidence: () => void;
  // The left sidebar folds to a rail of icons on wide screens; kept across pages.
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  // Where the floating assistant sits and how big it is, in pixels; null until the RM moves or resizes it.
  chatRect: ChatRect | null;
  setChatRect: (r: ChatRect | null) => void;
  // Passages the RM selected on a case page to send with the next question about that case, passagesOf; the
  // newest replaces the oldest, and selecting on another case starts over.
  passages: Passage[];
  passagesOf: string | null;
  addPassage: (smeId: string, p: Passage) => void;
  removePassage: (index: number) => void;
  clearPassages: () => void;
  // The tax code typed on the welcome page, for the sign-up form. Only in memory: never in the URL or storage.
  taxCode: string;
  setTaxCode: (code: string) => void;
};

export const useUi = create<UiState>()((set) => ({
  evidenceId: null,
  openEvidence: (id) => set({ evidenceId: id }),
  closeEvidence: () => set({ evidenceId: null }),
  sidebarOpen: true,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  chatRect: null,
  setChatRect: (r) => set({ chatRect: r }),
  passages: [],
  passagesOf: null,
  addPassage: (smeId, p) =>
    set((s) => {
      const kept = s.passagesOf === smeId ? s.passages.filter((x) => x.text !== p.text) : [];
      return { passagesOf: smeId, passages: [...kept, p].slice(-MAX_PASSAGES) };
    }),
  removePassage: (index) => set((s) => ({ passages: s.passages.filter((_, i) => i !== index) })),
  clearPassages: () => set({ passages: [] }),
  taxCode: '',
  setTaxCode: (taxCode) => set({ taxCode }),
}));
