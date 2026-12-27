import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import { APP_DOMAIN, APP_NAME } from "@/lib/config"
import { QUICK_FADE_SECONDS, STANDARD_TRANSITION_SECONDS } from "@/lib/motion"
import { ThemeProvider } from "next-themes"
import { Suspense, type CSSProperties } from "react"
import TermlyCMP from "./components/termly-cmp"

const motionStyles: CSSProperties & Record<`--${string}`, string> = {
  "--motion-quick": `${QUICK_FADE_SECONDS}s`,
  "--motion-standard": `${STANDARD_TRANSITION_SECONDS}s`,
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  metadataBase: new URL(APP_DOMAIN),
  title: {
    default: APP_NAME,
    template: `%s | ${APP_NAME}`,
  },
  description: `${APP_NAME} is an open source AI chat app. Use models from OpenAI, Anthropic, Google and others in one place.`,
  icons: {
    icon: [
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#383838" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const isOfficialDeployment = process.env.NIRO_OFFICIAL === "true"

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        style={motionStyles}
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {isOfficialDeployment ? (
          <Suspense>
            <TermlyCMP
              websiteUUID="7610a8ce-1520-4ed2-92cb-6d764531e5eb"
              autoBlock
            />
          </Suspense>
        ) : null}
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
