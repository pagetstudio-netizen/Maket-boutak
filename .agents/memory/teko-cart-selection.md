---
name: Sélection du panier
description: Garde-fou entre les cases de sélection du panier et les articles réellement soumis au paiement.
---

Ne pas afficher des cases de sélection d’articles comme si elles changeaient la commande tant que le calcul du panier, l’écran de paiement, la soumission de commande et la conservation des articles non sélectionnés ne prennent pas tous en charge cette sélection.

**Why:** une sélection visuelle non appliquée au paiement pourrait laisser croire à tort que certains articles ne seront pas facturés.

**How to apply:** avant d’ajouter cette interaction, propager les identifiants de lignes sélectionnées jusqu’à `placeOrder`, calculer le total uniquement sur ces lignes et conserver les autres articles dans le panier après la commande.
