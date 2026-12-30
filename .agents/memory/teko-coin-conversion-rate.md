---
name: Teko coin conversion rate
description: Rules for converting referral and loyalty coins into XOF.
---

Users choose an integer number of Teko coins, subject to the configured minimum. The configured FCFA amount is the value for that minimum coin amount; calculate larger eligible conversions proportionally and round down to whole FCFA. The server is authoritative, and the mobile preview must use the same calculation. Older app builds that omit the requested amount continue to convert only the configured minimum.

**Why:** The user asked to choose the coin amount and see its FCFA equivalent. Rounding down avoids crediting more than the configured rate, and the default amount preserves compatibility while the mobile app rollout catches up.

**How to apply:** Keep the minimum and the reference rate clear in the admin settings and user-facing conversion flow. Validate the selected amount and available balance on the server before writing a wallet transaction.
