import { create } from 'zustand';
import { DecryptedPassword, Vault } from '../types';

interface AppState {
  userId: string | null;
  email: string | null;
  isAuthenticated: boolean;
  cryptoKey: CryptoKey | null;
  passwords: DecryptedPassword[];
  showFavicons: boolean;
  vaults: Vault[];
  currentVault: Vault | null;
  
  setAuth: (isAuthenticated: boolean, key: CryptoKey | null, userId: string | null, email: string | null) => void;
  logout: () => void;
  setPasswords: (passwords: DecryptedPassword[]) => void;
  addPassword: (password: DecryptedPassword) => void;
  updatePassword: (id: string, password: DecryptedPassword) => void;
  deletePassword: (id: string) => void;
  setShowFavicons: (show: boolean) => void;
  setVaults: (vaults: Vault[]) => void;
  setCurrentVault: (vault: Vault | null) => void;
}

export const useStore = create<AppState>((set) => ({
  userId: null,
  email: null,
  isAuthenticated: false,
  cryptoKey: null,
  passwords: [],
  showFavicons: true,
  vaults: [],
  currentVault: null,
  
  setAuth: (isAuthenticated, cryptoKey, userId, email) => set({ isAuthenticated, cryptoKey, userId, email }),
  logout: () => set({ isAuthenticated: false, cryptoKey: null, passwords: [], userId: null, email: null, vaults: [], currentVault: null }),
  setPasswords: (passwords) => set({ passwords }),
  addPassword: (password) => set((state) => ({ passwords: [password, ...state.passwords] })),
  updatePassword: (id, password) => set((state) => ({
    passwords: state.passwords.map((p) => (p.id === id ? password : p)),
  })),
  deletePassword: (id) => set((state) => ({
    passwords: state.passwords.filter((p) => p.id !== id),
  })),
  setShowFavicons: (show) => set({ showFavicons: show }),
  setVaults: (vaults) => set({ vaults }),
  setCurrentVault: (currentVault) => set({ currentVault }),
}));
