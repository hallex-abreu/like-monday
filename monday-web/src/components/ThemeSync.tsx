"use client";

import { useEffect } from "react";
import { useUIStore } from "@/stores/uiStore";

// Mantém a classe `dark` do <html> sincronizada com o tema do store.
// Roda na montagem e sempre que `theme` muda (toggle ou rehydration do persist).
export function ThemeSync() {
  const theme = useUIStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  return null;
}
