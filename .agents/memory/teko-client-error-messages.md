---
name: Messages d’erreur côté client
description: Règle de confidentialité pour les erreurs d’authentification affichées dans TEKO Market.
---

Les erreurs d’authentification affichées aux utilisateurs doivent rester génériques, par exemple « Service de connexion indisponible. Veuillez réessayer plus tard. ». Ne pas révéler les codes d’erreur client, les détails d’identifiants ou les exceptions techniques.

**Why:** l’utilisateur a demandé de ne pas exposer les vraies erreurs ni leurs codes côté client.

**How to apply:** conserver une traduction neutre des erreurs dans les écrans et toasts de connexion, même si l’API renvoie un code plus précis.
