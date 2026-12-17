---
name: TEKO admin access
description: Keep the TEKO administrator console behind its configured private panel URL.
---

Serve the administrator console only on the HTTPS host and private path configured in `RESPONSABLE_PANEL_URL`. Do not mount an administrator route in the Replit preview. Do not change or expose the production private path.

**Why:** the user explicitly requested that the public `/admin` route never exist and that the administrator login remain behind the secret panel URL.

**How to apply:** when changing admin routing, preserve the Plesk private login path but keep Replit preview routes disabled.
