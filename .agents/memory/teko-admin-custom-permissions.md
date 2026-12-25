---
name: TEKO custom admin permissions
description: Durable access-control rules for composing administrator permissions by section.
---

Custom administrators can receive read and manage rights independently for each administration section. Manage includes read. Custom roles never receive permission to manage administrator accounts; only a super-administrator can do that. The Plesk API must enforce permissions for each requested section and HTTP method, not rely only on hidden navigation. Changing an administrator's role or permissions revokes their existing sessions, and the system must preserve at least one active super-administrator.

**Why:** The user wants to divide KYC, refunds, and other work among staff while limiting access to data and actions they have not authorized.

**How to apply:** When changing admin access, keep rights composable across all sections, enforce them in both the panel and API, and preserve the fixed-role behavior for existing administrators.
