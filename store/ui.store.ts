import { create } from "zustand";

/**
 * Estado de UI global para abrir diálogos desde el header (antes eran botones
 * flotantes): alta de envío, búsqueda de envíos y la bienvenida (solo dev).
 * Se usa un store porque los diálogos viven en árboles distintos al header.
 */
interface UiStore {
  addShipmentOpen: boolean;
  searchOpen: boolean;
  /** Guía con la que abre el buscador ("" = vacío, como desde el header). */
  searchQuery: string;
  welcomeOpen: boolean;
  setAddShipmentOpen: (v: boolean) => void;
  setSearchOpen: (v: boolean) => void;
  /** Abre el buscador ya con el expediente de esa guía. */
  openSearchFor: (query: string) => void;
  setWelcomeOpen: (v: boolean) => void;
}

export const useUiStore = create<UiStore>((set) => ({
  addShipmentOpen: false,
  searchOpen: false,
  searchQuery: "",
  welcomeOpen: false,
  setAddShipmentOpen: (v) => set({ addShipmentOpen: v }),
  setSearchOpen: (v) => set({ searchOpen: v, searchQuery: "" }),
  openSearchFor: (query) => set({ searchOpen: true, searchQuery: query }),
  setWelcomeOpen: (v) => set({ welcomeOpen: v }),
}));
