---
name: TEKO admin geolocation
description: Restrict the private administrator panel to trusted Togo geolocation without restricting the marketplace app.
---

The private administrator panel, its assets, and administrator API routes must allow only requests whose trusted proxy country header is `TG`. If the country is missing or untrusted, deny access with a generic response. Do not apply this restriction to customer or seller marketplace routes.

**Why:** The user requested Togo-only access to the administrator authentication page, selected fail-closed behavior when location is unknown, and said not to block the application.

**How to apply:** Keep the gate server-side. Trust `CF-IPCountry` only from configured reverse-proxy peers in `TRUSTED_PROXY_IPS`; ensure Cloudflare overwrites the header and the Plesk origin is not directly exposed. A missing header should block only the admin surface.
