/** Shared by server and client: tag UIDs are stored as uppercase hex without separators. */
export const normaliseUid = (raw: string) => raw.replace(/[^0-9a-f]/gi, "").toUpperCase();
