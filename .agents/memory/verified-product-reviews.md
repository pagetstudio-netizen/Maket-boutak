---
name: Verified product reviews
description: Eligibility requirements for customer product reviews.
---

Only the account that owns a valid, paid order containing the product may review it, and only after delivery and the buyer's receipt confirmation. Keep reviews tied to that order and product. Derive shop stars from the mean of unique verified product-review ratings for that shop, rounded to one decimal; show no shop rating until at least one such review exists. Never fall back to a saved or demo shop rating.

**Why:** The user wants reviews to reflect a real purchase and actual receipt, and explicitly rejected shop ratings without customer reviews.

**How to apply:** Check buyer identity, verified payment, delivered status, receipt confirmation, and a matching order item before accepting or displaying a review. Aggregate only verified ratings linked to products in the shop, and enforce the same eligibility rule on the server when backend services are connected.
