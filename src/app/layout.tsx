import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VortexCut Studio — Editor de Vídeo com IA",
  description:
    "Editor de vídeo completo no navegador com Inteligência Artificial integrada: Diretor IA que monta sua timeline, chat com raciocínio profundo, roteiros virais, filtros, transições e exportação direta.",
  keywords: [
    "editor de vídeo",
    "inteligência artificial",
    "vortexai",
    "gerar vídeo com IA",
    "viral",
    "reels",
    "tiktok",
    "timeline",
    "filtros",
  ],
  authors: [{ name: "VortexCut Studio" }],
  openGraph: {
    title: "VortexCut Studio — Editor de Vídeo com IA",
    description:
      "Edite vídeos como um estúdio. Crie com inteligência artificial.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08080d",
};

// Applies the persisted theme before paint to avoid a flash of the wrong mode.
const themeScript = `(function(){try{var t=localStorage.getItem('vc-theme');if(t==='light'){document.documentElement.classList.remove('dark');}else{document.documentElement.classList.add('dark');}}catch(e){document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* suppressHydrationWarning: browser extensions (translators/AI overlays)
          inject attributes like bis_* or __processed_*__ into <body> before
          React hydrates — that noise is external, not an app bug. */}
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
