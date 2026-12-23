---
name: Heures des alertes TEKO
description: Fuseau horaire à utiliser dans les alertes de sécurité Telegram.
---

Afficher l’heure réelle de l’événement de sécurité en heure du Togo (`Africa/Lome`, UTC+00:00), même si l’envoi Telegram intervient plus tard. Les alertes déjà en file avant ce changement ne sont pas réécrites.

**Why:** Le serveur peut fonctionner dans un fuseau différent et les administrateurs peuvent consulter les messages depuis un autre pays; une heure fixe et explicitement nommée évite les ambiguïtés.

**How to apply:** Pour les alertes formatées depuis `teko_security_events`, utiliser son `occurred_at`; pour une alerte directe non enregistrée, utiliser l’heure de génération.
