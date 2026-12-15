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
  title: "2026 대림절 묵상집 | 다드림청소년부",
  description: "온천제일교회 다드림청소년부 2026 대림절 묵상집",
  appleWebApp: {
    capable: true,
    title: "대림절묵상 2026",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#064e3b",
};

// React가 준비되기 전에 크롬이 보내는 설치 이벤트를 놓치지 않도록 미리 받아 둠
const captureInstallPrompt = `
window.__installPrompt = null;
window.addEventListener("beforeinstallprompt", function (e) {
  e.preventDefault();
  window.__installPrompt = e;
  window.dispatchEvent(new Event("dadream-install-ready"));
});
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: captureInstallPrompt }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
