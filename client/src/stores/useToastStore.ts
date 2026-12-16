import { create } from 'zustand';

export interface ToastItem {
  id: number;
  message: string;
  type: 'ok' | 'bad';
}

interface ToastState {
  toasts: ToastItem[];
  push: (message: string, bad?: boolean) => void;
  remove: (id: number) => void;
}

let nextId = 1;
export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (message, bad = false) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts, { id, message, type: bad ? 'bad' : 'ok' }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, bad ? 4200 : 2600);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (msg: string, bad = false) => useToastStore.getState().push(msg, bad);
