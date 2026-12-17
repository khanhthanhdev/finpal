import { create } from 'zustand';

// UI-only state. The case's workflow state and the user's role always come from the API.
type UiState = {
  evidenceId: string | null;
  openEvidence: (id: string) => void;
  closeEvidence: () => void;
  // The left sidebar folds to a rail of icons on wide screens; kept across pages.
  sidebarOpen: boolean;
  toggleSidebar: () => void;
};

export const useUi = create<UiState>()((set) => ({
  evidenceId: null,
  openEvidence: (id) => set({ evidenceId: id }),
  closeEvidence: () => set({ evidenceId: null }),
  sidebarOpen: true,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
