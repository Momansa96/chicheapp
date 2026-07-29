import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { siteUrl } from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Sans metadataBase, Next émet des URLs OG relatives — que le crawler
  // WhatsApp ignore, ce qui vide l'aperçu du lien partagé (§4).
  metadataBase: new URL(siteUrl()),
  title: "Chiche",
  description: "Lance un chiche, partage le lien, vois qui relève.",

  /**
   * `apple-mobile-web-app-capable` sur TOUTES les pages, alors que le manifest
   * reste cantonné à `/app`. Les deux mécanismes sont distincts, et c'est
   * celui-ci qui décide du mode standalone sur iOS.
   *
   * Sans lui, « Sur l'écran d'accueil » déclenché depuis la landing produisait
   * une icône qui rouvrait Safari avec sa barre. `navigator.standalone` restait
   * faux, donc `lireEtatPush()` répondait « indisponible », donc le bouton
   * d'activation ne s'affichait jamais : l'utilisateur croyait avoir installé
   * l'app et n'aurait jamais reçu une seule notification, sans le moindre
   * message. Silencieux et indétectable — depuis la page, un marque-page mort
   * ne se distingue pas d'une visite Safari ordinaire.
   *
   * Le manifest, lui, ne bouge pas : son `scope` vaut `/app`, et l'élargir
   * ferait tomber `/c/[slug]` dans le périmètre de l'app installée.
   */
  appleWebApp: {
    capable: true,
    title: "Chiche",
    statusBarStyle: "default",
  },

  /**
   * La forme historique, en plus.
   *
   * `appleWebApp.capable` n'émet plus que `<meta name="mobile-web-app-capable">`
   * depuis Next 16 — la forme standardisée, que Safari n'honore que depuis
   * iOS 17.4. En dessous, seule `apple-mobile-web-app-capable` produit le mode
   * standalone, et Next n'offre aucun autre moyen de l'émettre. Vérifié dans le
   * HTML rendu : sans cette ligne, la balise est absente.
   *
   * `/app` ne s'en aperçoit pas — il tient son mode standalone du manifest,
   * dont `display` vaut `standalone`. C'est la landing, sans manifest, qui en
   * dépend entièrement.
   */
  other: { "apple-mobile-web-app-capable": "yes" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
