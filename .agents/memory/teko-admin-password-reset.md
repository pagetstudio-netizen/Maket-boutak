---
name: Réinitialisation admin des mots de passe
description: Sépare la réinitialisation initiée par l’administrateur de la récupération de mot de passe côté utilisateur.
---

L’action de réinitialisation du mot de passe dans le panneau administrateur ne doit pas remplacer ni supprimer la page de récupération de mot de passe côté utilisateur.

**Why:** l’utilisateur a explicitement demandé de garder la page et le système de récupération existants tout en ajoutant une action admin distincte.

**How to apply:** quand une réinitialisation admin est modifiée, conserver le parcours utilisateur existant et traiter l’action admin comme une fonction séparée, protégée et auditée.
