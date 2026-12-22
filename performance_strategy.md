# Performance Strategy

## Hot paths
- Marketplace browsing and authenticated marketplace bootstrap/seller inventory requests are product-facing API paths.
- Administrator notification broadcasts are an operator path that can scale with audience size.

## Large / growing tables
- Unknown — no live database metrics are available. Product inventory and recipient/token collections can grow with user activity.

## Dismissed categories
- (None yet)
