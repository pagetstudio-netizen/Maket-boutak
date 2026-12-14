---
name: Digital product delivery
description: Product categories, local digital-file drafts, and safe buyer access for TEKO.
---

Digital-product shop category can be combined with other store categories. Sellers can select a digital product format and attach supported files to a draft.

Store seller-uploaded images such as product photos, shop logos, and banners on `medias.myteko.me`; save only each resulting URL in Supabase. Do not implement or alter image/icon assets until the user resumes this work.

**Why:** The current app does not verify real payments or provide private server storage, so a client-side file must never be treated as a paid download.

**How to apply:** Upload image files to the media host and persist their URLs only. Keep file URIs out of public product and order records. Do not unlock or expose digital downloads until payment verification and authenticated private storage are connected.
