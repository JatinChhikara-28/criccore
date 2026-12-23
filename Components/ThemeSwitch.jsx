"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export default function ThemeSwitch() {
  const { setTheme } = useTheme();
  return (
    <div className="switch" role="group" aria-label="Appearance">
      {[[Sun, "Light"], [Moon, "Glass Cobalt"]].map(([Icon, name], i) => (
        <button key={name} aria-label={name} title={name}
          onClick={() => setTheme(i ? "dark" : "light")}>
          <Icon size={18} strokeWidth={1.6} />
        </button>
      ))}
    </div>
  );
}
