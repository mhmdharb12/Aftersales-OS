/** Client-safe twin of lib/files fileUrl. */
export const fileUrl = (key: string) => (key.startsWith("data:") ? key : `/api/files/${key}`);
