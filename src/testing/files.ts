/** Every contract file, and by its place here the twelve ports it takes from `CONTRACT_PORT_BASE`, four a database. A new file goes last. */
export const FILES = ["base", "first-day", "proofs", "money", "doors", "roles", "crowd", "guest", "office", "guide", "calloff", "desk-money", "figures", "install", "on-file", "review", "to-the-end", "erased", "currency", "invoices"] as const;
export type FileName = (typeof FILES)[number];
