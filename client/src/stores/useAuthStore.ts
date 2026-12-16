import { create } from 'zustand';
import { api } from '../lib/api';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  loading: boolean;
  fetchMe: (isPublic?: boolean) => Promise<User | null>;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  fetchMe: async (isPublic = false) => {
    set({ loading: true });
    try {
      const u = await api<User>('/api/me', { public: isPublic });
      set({ user: u, loading: false });
      return u;
    } catch {
      set({ user: null, loading: false });
      return null;
    }
  },
  setUser: (user) => set({ user, loading: false }),
  logout: async () => {
    await api('/api/logout', { body: {}, public: true });
    set({ user: null });
  },
}));
