import { create } from "zustand";
import { api } from "../api/client";

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem("dpr_token") || null,
  checking: true,

  checkSession: async () => {
    const tok = localStorage.getItem("dpr_token");
    if (!tok) {
      set({ user: null, token: null, checking: false });
      return;
    }
    try {
      const res = await api.auth.me();
      set({ user: res.user, token: tok, checking: false });
    } catch {
      localStorage.removeItem("dpr_token");
      set({ user: null, token: null, checking: false });
    }
  },

  login: async (email, password, remember_me) => {
    const res = await api.auth.login({ email, password, remember_me });
    localStorage.setItem("dpr_token", res.token);
    set({ user: res.user, token: res.token, checking: false });
    return res.user;
  },

  register: async (payload) => {
    const res = await api.auth.register(payload);
    localStorage.setItem("dpr_token", res.token);
    set({ user: res.user, token: res.token, checking: false });
    return res.user;
  },

  logout: async () => {
    try {
      await api.auth.logout();
    } catch {
      // ignore
    }
    localStorage.removeItem("dpr_token");
    set({ user: null, token: null, checking: false });
  },
}));
