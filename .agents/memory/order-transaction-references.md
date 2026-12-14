---
name: Order and transaction references
description: Display format for customer and seller order and payment references.
---

Display order references with the `TKOE` prefix and transaction references with the `TKT` prefix. Do not include year segments in either displayed reference. Preserve existing internal order IDs and use the formatted references only for display and search.

**Why:** The user approved the TKOE and TKT prefixes and asked to replace year-based reference segments with a clearer reference.

**How to apply:** Use the shared formatter anywhere a customer or seller sees an order or transaction reference; keep database identifiers unchanged for API relationships.
