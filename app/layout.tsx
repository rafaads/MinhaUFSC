import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

import { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const SITE_DESCRIPTION = "Planeje e organize sua grade curricular universitária do começo ao fim.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MinhaUFSC",
    template: "%s | MinhaUFSC",
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: '/icon.jpg',
    apple: '/icon.jpg',
  },
  openGraph: {
    title: "MinhaUFSC",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "MinhaUFSC",
    images: [
      {
        url: "/icon.jpg",
        width: 512,
        height: 512,
        alt: "MinhaUFSC Logo",
      },
    ],
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "MinhaUFSC - Planejador de Grade Curricular",
    description: SITE_DESCRIPTION,
    images: ["/icon.jpg"],
  },
  verification: {
    google: "EH4gahostTccN-LRM-LGTdkgjzSSY648CO5X9SddRvA",
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "MinhaUFSC",
  alternateName: ["Minha UFSC", "App UFSC", "MinhaUFSC App", "Meu UFSC"],
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  inLanguage: "pt-BR",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "BRL",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={inter.className}>

        <div
          dangerouslySetInnerHTML={{
            __html: `<script type="application/ld+json">${JSON.stringify(
              websiteJsonLd,
            ).replace(/</g, "\\u003c")}</script>`,
          }}
        />
        <div className="min-h-screen bg-white text-foreground">
          <header className="border-b border-border bg-white">
            <div className="container mx-auto px-4 py-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-xl font-bold text-[#1E3A8A]">MinhaUFSC</h1>
                <a
                  href="https://github.com/rafaads/MinhaUFSC"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Repositório no GitHub"
                  title="GitHub"
                  className="text-[#1E3A8A] hover:opacity-80 transition-opacity"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                    className="w-6 h-6"
                  >
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </header>
          <main className="w-full mx-auto px-4 py-8 bg-white">{children}</main>
        </div>
      </body>
    </html>
  );
}
