---
name: Seller analytics truthfulness
description: Data integrity rules for seller-facing statistics and reports.
---

Seller statistics must come from recorded shop products, orders, ads, payment verification, and explicit country fields. Do not invent visitor counts, profit estimates, countries, or revenue. Revenue must be backed by verified payments; unavailable metrics should show a clear empty or unavailable state.

**Why:** The user explicitly requires real marketplace data and rejects fabricated statistics.

**How to apply:** When adding analytics or reports, confirm each metric has a stored source. Keep it unavailable until that source is collected; do not derive visitor or profit values from unrelated data.
