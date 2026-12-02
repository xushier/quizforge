"use client";

import { Moon, Palette, Sun, SunMoon } from "lucide-react";
import { THEME_COLORS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/theme-provider";

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { mode, color, setMode, setColor } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size={compact ? "icon" : "icon"} title="外观设置" aria-label="外观设置">
          <Palette className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>显示模式</DropdownMenuLabel>
        <div className="grid grid-cols-3 gap-1 p-1">
          {[
            { key: "light", label: "明亮", icon: Sun },
            { key: "dark", label: "暗黑", icon: Moon },
            { key: "auto", label: "自动", icon: SunMoon },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setMode(item.key as "light" | "dark" | "auto")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs transition-colors",
                  mode === item.key
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>主题色</DropdownMenuLabel>
        <div className="grid grid-cols-4 gap-2 p-2">
          {THEME_COLORS.map((item) => (
            <button
              key={item.key}
              type="button"
              title={item.label}
              onClick={() => setColor(item.key)}
              className={cn(
                "group flex items-center justify-center rounded-lg p-1.5 transition-colors hover:bg-accent",
                color === item.key && "bg-accent"
              )}
            >
              <span
                className={cn(
                  "h-6 w-6 rounded-full border-2 border-transparent ring-offset-2 ring-offset-popover transition-all",
                  color === item.key && "border-foreground/80 ring-1 ring-foreground/20"
                )}
                style={{ backgroundColor: item.color }}
              />
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
