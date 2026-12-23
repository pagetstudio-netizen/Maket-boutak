---
name: Politique de localisation TEKO
description: Consentement, portée et visibilité des positions utilisées dans TEKO Market.
---

À chaque ouverture sans session authentifiée, TEKO affiche les deux écrans d’introduction. Une session authentifiée arrive directement à l’espace correspondant à son rôle. Après la continuation de l’introduction, TEKO demande la localisation au premier plan avec la boîte de dialogue native; l’écran explicatif approuvé apparaît après un refus. La personne peut réessayer ou continuer sans autorisation; l’application ne bloque ni la navigation ni la connexion. Si l’autorisation est désactivée définitivement, le bouton d’autorisation ouvre les réglages. La notification push est demandée séparément et son refus ne bloque pas l’application.

Le serveur conserve une seule position actuelle par compte, mise à jour à l’ouverture de l’application, à la connexion et lors d’une action GPS autorisée. La localisation reste facultative, les connexions fonctionnent sans coordonnées, et la position est actualisée quand l’application revient au premier plan après une autorisation dans les réglages. Ne pas créer d’historique GPS ni activer le suivi en arrière-plan. La position précise est visible uniquement aux administrateurs ayant `security.read`. Les alertes peuvent inclure une ville ou une région déclarée par l’appareil, clairement signalée comme non vérifiée; les connexions d’administration utilisent l’estimation approximative par IP.

**Why:** Le propriétaire a précisé que les deux étapes d’introduction doivent s’afficher à chaque lancement non authentifié, tandis qu’une session connectée doit arriver directement dans son espace. La localisation reste facultative après un refus.

**How to apply:** Ne pas mémoriser la fin de l’introduction entre deux lancements; préserver l’ordre de demande natif, le texte approuvé, l’accès facultatif, la dernière position uniquement et les limites de visibilité du profil et du panneau admin.
