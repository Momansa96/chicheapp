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

// Mêmes tracés que src/components/PoisChiche.tsx, dans un viewBox 64. Les deux
// jeux doivent rester synchronisés : c'est le même logo, dessiné deux fois
// parce que sharp ne sait pas rendre un composant React.
const CORPS =
  "M36.4 4.1c-3-1-6.1.3-8.1 3.2C15.4 10.3 5.6 20.9 5.6 33.6 5.6 47.2 17.3 58.7 31.9 58.7c15.1 0 27.1-11.3 27.1-25.4 0-11.2-7.5-20.7-18.1-24.1-.6-2.7-2.1-4.4-4.5-5.1z";
const OMBRE =
  "M5.6 33.6C5.6 47.2 17.3 58.7 31.9 58.7 47 58.7 59 47.4 59 33.3 58.2 47 46.6 56.2 31.9 56.2 17.2 56.2 6.4 47 5.6 33.6z";
const REFLET = "M28.3 7.3C15.4 10.3 5.6 20.9 5.6 33.6c3.6-10.9 10.6-18.4 21-22.6z";

const CREME = "#f2e7d3";
const CHICHE = "#b87d24";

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
         <path d="${CORPS}" fill="${CHICHE}"/>
         <path d="${OMBRE}" fill="#000" fill-opacity=".12"/>
         <path d="${REFLET}" fill="#fff" fill-opacity=".34"/>
         <g fill="#000" fill-opacity=".06">
           <circle cx="19.5" cy="26" r="1.6"/>
           <circle cx="46" cy="24" r="1.3"/>
           <circle cx="42" cy="46" r="1.5"/>
         </g>
         <g fill="${CREME}" stroke="${CREME}">
           <circle cx="24.4" cy="31.4" r="3.1"/>
           <path d="M35.4 32.6c1.8-2.9 6.3-2.9 8.1 0" fill="none" stroke-width="2.8" stroke-linecap="round"/>
           <path d="M25.2 40.2c3.4 4.8 11.1 4.8 14.5-.9" fill="none" stroke-width="2.8" stroke-linecap="round"/>
         </g>
       </g>
     </svg>`,
  );
}

/**
 * Badge de notification Android — une silhouette, sur fond TRANSPARENT.
 *
 * Android ne lit que le canal alpha du badge : tout pixel opaque devient blanc.
 * Réutiliser l'icône ordinaire, dont la tuile crème est pleine, produisait donc
 * un carré blanc dans la barre d'état. Ni couleur, ni visage, ni tuile : à la
 * taille où il s'affiche (~24 dp), seule la forme se lit.
 */
function svgBadge(taille) {
  const echelle = (taille * 0.92) / 64;
  const marge = (taille - 64 * echelle) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 ${taille} ${taille}">
       <g transform="translate(${marge},${marge}) scale(${echelle})">
         <path d="${CORPS}" fill="#ffffff"/>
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

await sharp(svgBadge(96)).png().toFile("public/icons/badge-96.png");
console.log("✓ public/icons/badge-96.png (96px, silhouette sur transparent)");
