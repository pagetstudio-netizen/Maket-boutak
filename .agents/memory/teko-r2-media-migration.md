---
name: Migration des images TEKO vers R2
description: Conservation des copies Plesk et séparation des références Supabase pendant la migration de médias.
---

Pendant la migration des médias vers Cloudflare R2, ne supprimer aucune copie Plesk avant que la copie R2 correspondante ait été vérifiée. Le bucket public des médias et le bucket privé KYC restent séparés; les fichiers KYC ne reçoivent jamais d’URL publique. Supabase stocke seulement les références, les contrôles de somme et les métadonnées de fichier, jamais les octets des images.

**Why:** le propriétaire de TEKO a explicitement demandé de vérifier la migration avant de retirer les anciennes copies et de garder les images hors de Supabase.

**How to apply:** copier puis vérifier les objets R2 avant de basculer leurs références; conserver les copies Plesk pendant la bascule et ne lancer aucune suppression groupée sans confirmation explicite.

Plesk installe les dépendances de l’API avec `npm ci`. Quand une dépendance de l’API change, garder son `package-lock.json` imbriqué synchronisé avec `package.json`; le verrou pnpm du monorepo ne suffit pas à Plesk.

**Why:** Plesk a refusé d’installer le SDK R2 parce que son `package-lock.json` ne contenait pas la nouvelle dépendance.

**How to apply:** régénérer et valider le lockfile npm du paquet API avant de pousser une nouvelle dépendance vers `main`.
