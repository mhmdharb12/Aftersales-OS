/** Capitalises the first letter of each word as a name is typed ("sara al ahmed" → "Sara Al Ahmed"). */
export const titleCase = (v: string) => v.replace(/(^|[\s\-'])(\p{Ll})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
