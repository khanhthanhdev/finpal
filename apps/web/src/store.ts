import { create } from 'zustand';

// UI-only state. The case's workflow state and the user's role always come from the API.
type UiState = {
  evidenceId: string | null;
  openEvidence: (id: string) => void;
  closeEvidence: () => void;
};

export const useUi = create<UiState>()((set) => ({
  evidenceId: null,
  openEvidence: (id) => set({ evidenceId: id }),
  closeEvidence: () => set({ evidenceId: null }),
}));
