#!/usr/bin/env node
/**
 * Génère le jeu d'icônes de la PWA à partir de la mascotte (§2, §10 étape 3).
 *
 * Les PNG produits sont commités : on ne veut pas d'une dépendance de build
 * pour quatre fichiers qui ne changent qu'avec l'identité visuelle.
 *
 * Relancer après toute modification du tracé : npm run icons
 */
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

// Même tracé que src/components/PoisChiche.tsx, dans un viewBox 64.
const POIS =
  "M32 5c-3.7 0-6.3 2.3-7.9 4.9C13.3 12.7 5.5 22.2 5.5 33.5 5.5 46.9 17.4 58 32 58s26.5-11.1 26.5-24.5c0-11.3-7.8-20.8-18.6-23.6C38.3 7.3 35.7 5 32 5z";

const CREME = "#f2e7d3";
const CHICHE = "#c68f4a";

/**
 * @param couverture Fraction de la tuile occupée par le pois chiche.
 *   0.8 pour une icône classique ; 0.58 pour une icône `maskable`, dont la
 *   zone sûre ne fait que 80 % du diamètre — au-delà, Android rogne la forme.
 */
function svg(taille, couverture) {
  const echelle = (taille * couverture) / 64;
  const marge = (taille - 64 * echelle) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 ${taille} ${taille}">
       <rect width="${taille}" height="${taille}" fill="${CREME}"/>
       <g transform="translate(${marge},${marge}) scale(${echelle})">
         <path d="${POIS}" fill="${CHICHE}"/>
       </g>
     </svg>`,
  );
}

const cibles = [
  ["public/icons/icon-192.png", 192, 0.8],
  ["public/icons/icon-512.png", 512, 0.8],
  ["public/icons/icon-maskable-512.png", 512, 0.58],
  // Conventions Next : servies en /icon.png et /apple-icon.png, et référencées
  // automatiquement dans le <head>.
  ["src/app/icon.png", 96, 0.8],
  ["src/app/apple-icon.png", 180, 0.8],
];

await mkdir("public/icons", { recursive: true });

for (const [chemin, taille, couverture] of cibles) {
  await sharp(svg(taille, couverture)).png().toFile(chemin);
  console.log(`✓ ${chemin} (${taille}px)`);
}
