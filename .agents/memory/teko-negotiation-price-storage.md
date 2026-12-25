---
name: Prix des négociations TEKO
description: Garder les offres en XOF entier même si PostgreSQL renvoie le prix du produit sous forme décimale.
---

Les prix produits peuvent être renvoyés par PostgreSQL sous forme numérique décimale, par exemple `3150.00`, tandis que le prix initial et le montant proposé d’une offre sont des entiers en F CFA. Normaliser le prix du produit à l’entier XOF le plus proche avant validation et insertion, et conserver les montants d’offre entiers.

**Why:** l’API de production a rejeté une chaîne numérique décimale liée à la colonne entière `original_price`; les offres TEKO sont exprimées en XOF entiers.

**How to apply:** convertir explicitement les prix issus du produit avant de les lier à SQL dans les routes d’offre; ce cas ne nécessite pas de migration.
