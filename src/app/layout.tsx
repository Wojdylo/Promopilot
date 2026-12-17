import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PromoPilot", template: "%s | PromoPilot" },
  description: "Lokalny asystent AI do promocji wydarzeń",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#80CBEA" },
    { media: "(prefers-color-scheme: dark)", color: "#1D5A74" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="top-center" richColors={false} containerAriaLabel="Powiadomienia" />
        </ThemeProvider>
      </body>
    </html>
  );
}
