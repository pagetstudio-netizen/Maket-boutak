---
name: Démarrage hors ligne TEKO
description: Priorité de l’écran hors ligne par rapport à la vérification de version au lancement.
---

Au démarrage, conserver l’écran de chargement progressif et l’apparence existante de l’écran hors ligne. Si le réseau est indisponible, afficher l’écran hors ligne plutôt que l’erreur de vérification de version.

**Why:** sans Internet, la vérification de version ne peut pas répondre et ne doit pas masquer l’état utile à l’utilisateur.

**How to apply:** lors des changements au démarrage mobile, donner priorité à un état réseau explicitement hors ligne et classer les erreurs de transport comme indisponibilité réseau; ne pas refaire les deux écrans.
