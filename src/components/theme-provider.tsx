"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

type ThemeMode = "light" | "dark" | "auto";

interface ThemeContextValue {
  mode: ThemeMode;
  color: string;
  setMode: (mode: ThemeMode) => void;
  setColor: (color: string) => void;
  resolvedDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(mode: ThemeMode, color: string) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = mode === "dark" || (mode === "auto" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.setAttribute("data-theme-color", color);
  return dark;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("auto");
  const [color, setColorState] = useState("blue");
  const [resolvedDark, setResolvedDark] = useState(false);

  useEffect(() => {
    const storedMode = (localStorage.getItem("qf-theme-mode") as ThemeMode) || "auto";
    const storedColor = localStorage.getItem("qf-theme-color") || "blue";
    setModeState(storedMode);
    setColorState(storedColor);
    setResolvedDark(applyTheme(storedMode, storedColor));

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      const currentMode = (localStorage.getItem("qf-theme-mode") as ThemeMode) || "auto";
      const currentColor = localStorage.getItem("qf-theme-color") || "blue";
      setResolvedDark(applyTheme(currentMode, currentColor));
    };
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem("qf-theme-mode", next);
    const effectiveColor = localStorage.getItem("qf-theme-color") || "blue";
    setResolvedDark(applyTheme(next, effectiveColor));
  }, []);

  const setColor = useCallback((next: string) => {
    setColorState(next);
    localStorage.setItem("qf-theme-color", next);
    const effectiveMode = (localStorage.getItem("qf-theme-mode") as ThemeMode) || "auto";
    setResolvedDark(applyTheme(effectiveMode, next));
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, color, setMode, setColor, resolvedDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
