/** Staff screens never show one-time codes: a code an advisor can read would defeat the collection check. */
export function maskCodes(body: string, templateCode?: string | null) {
  if (templateCode === "M21" || /verification code/i.test(body)) return body.replace(/\b\d{6}\b/g, "••••••");
  return body;
}
