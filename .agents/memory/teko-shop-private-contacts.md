---
name: Coordonnées privées des boutiques
description: Politique TEKO pour les coordonnées de contact et réseaux sociaux enregistrés sur les boutiques vendeurs.
---

Les coordonnées de boutique — téléphone, e-mail, WhatsApp et réseaux sociaux — ne doivent pas être configurables ou visibles dans l’espace vendeur ni affichées aux clients. Les administrateurs ayant le droit de lecture des boutiques peuvent les consulter dans le panneau. Conserver les données déjà enregistrées; ne pas les supprimer lors du masquage.

**Why:** l’utilisateur veut réserver ces informations à l’administration et ne pas les afficher sur les pages vendeurs.

**How to apply:** filtrer les données côté API pour les réponses publiques et vendeurs, refuser les nouvelles modifications vendeur, et les exposer uniquement par les routes administrateur autorisées.
