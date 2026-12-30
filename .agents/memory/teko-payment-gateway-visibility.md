---
name: Payment gateway visibility
description: Customer-facing TEKO payment screens must not expose internal gateway brand names.
---

Hide internal payment gateway names such as FeexPay and Gombo+ from customer-facing checkout results, payment notifications, receipts, and transaction history, and from seller notification text. The integration-routing console should use generic gateway labels instead of provider names. Continue to show the operator the customer selected (Mixx, Moov, T-Money, or Flooz). Preserve provider IDs, references, and routing details internally for processing and reconciliation. For unknown payment-provider values, display a generic payment label rather than the raw value.

**Why:** The user explicitly asked to keep gateway names out of customer and seller notifications and the integration console while retaining operator names and internal payment routing.

**How to apply:** Use selected operator IDs for public labels and generic status copy for gateway outcomes. Sanitize notification text at the API and client boundaries, and map internal provider IDs to neutral labels in the integration UI. Do not render raw `payment.provider` or provider-name fields to customers.
