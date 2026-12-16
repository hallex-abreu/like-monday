import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/Toaster";
import { ThemeSync } from "@/components/ThemeSync";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Friday",
  description: "Friday — Next.js + Go",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          // Aplica o tema persistido antes do paint para evitar flash de cor.
          dangerouslySetInnerHTML={{
            __html: `try{var s=JSON.parse(localStorage.getItem('monday.ui')||'{}');if(s&&s.state&&s.state.theme==='dark'){document.documentElement.classList.add('dark')}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full">
        <ThemeSync />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
