---
name: EAS package lock portability
description: Keep Expo package lockfiles installable by EAS after adding native modules in Replit.
---

After adding Expo modules through the Replit package installer, check `package-lock.json` for `package-firewall.replit.internal` URLs. Replace only those tarball URLs with the matching public npm registry URLs, preserving package versions and integrity hashes.

**Why:** A package can be present locally while a workspace-internal tarball URL is unreachable during an EAS cloud dependency install.

**How to apply:** Before an EAS build, inspect the lockfile's `resolved` URLs whenever Expo dependencies were added or updated in Replit.
