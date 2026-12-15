const PUBLIC_CUSTOMER_ACTIONS = new Set(['categories', 'filters', 'support']);

export function customerActionRequiresAuth(action, authenticated) {
  if (authenticated) return false;
  return !PUBLIC_CUSTOMER_ACTIONS.has(action);
}
