---
name: Customer authentication gates
description: TEKO customer dashboard rules for guest access and protected account actions.
---

Guests may explore categories and products, use product filters, and open assistance. The Orders and Profile/Account tabs should show a dedicated “Compte requis” page with separate sign-in and account-creation actions; after authentication, return to the tab they requested. Require authentication for dashboard shortcuts to favorites, orders, cart, and friend referrals.

**Why:** the user asked these customer-account actions to require sign-in while preserving product discovery, filtering, and assistance for guests.

**How to apply:** render the access page in unauthenticated Orders and Profile tabs, route its buttons to sign-in or client registration, and preserve the requested tab after authentication. Keep public actions available without an account and default unknown customer actions to requiring authentication.
