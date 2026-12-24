export function createSubmissionId() {
  const randomPart = `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `teko-${Date.now().toString(36)}-${randomPart}`.slice(0, 120);
}
