import type { Metadata } from "next";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ensureBootstrap } from "@/lib/bootstrap";
import { getPublicSettings } from "@/lib/settings";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSettings();
  return {
    title: {
      default: `${settings.name} · ${settings.subtitle}`,
      template: `%s · ${settings.name}`,
    },
    description: settings.subtitle,
    icons: settings.logo
      ? [{ url: settings.logo }]
      : {
          icon: [
            { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
            { url: "/favicon.svg", type: "image/svg+xml" },
            { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
          apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
        },
  };
}

const THEME_SCRIPT = `
(function () {
  try {
    var mode = localStorage.getItem("qf-theme-mode") || "auto";
    var color = localStorage.getItem("qf-theme-color") || "blue";
    var dark = mode === "dark" || (mode === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.setAttribute("data-theme-color", color);
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await ensureBootstrap();
  const settings = await getPublicSettings();

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <ThemeProvider>
          {children}
          <Toaster richColors position="top-center" closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
