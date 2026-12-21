---
name: Messages d’erreur côté client
description: Règle de clarté et de confidentialité pour les erreurs d’authentification et de paiement dans TEKO Market.
---

Afficher un message clair en français pour les erreurs de connexion et de paiement que l’utilisateur peut corriger (par exemple identifiants incorrects ou numéro Mobile Money manquant). Pour une panne ou une indisponibilité du service, afficher un avis neutre. Ne jamais afficher de code d’erreur, détail interne ou exception technique. Pour l’authentification, garder le même message pour un e-mail inconnu et un mot de passe incorrect.

**Why:** l’utilisateur veut distinguer les erreurs actionnables des pannes, sans exposer les codes techniques ni révéler si un e-mail est enregistré.

**How to apply:** convertir les codes d’API connus en messages français utiles dans les écrans et toasts; utiliser un texte neutre pour les erreurs inconnues ou les pannes serveur.
