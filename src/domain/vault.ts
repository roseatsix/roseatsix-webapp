import type { Attachment } from '../files/store';
import { startOfDay } from './dates';
import type { Shared } from './types';

/** Vault document types (V01 chips). Renewal types are renewed; the rest simply expire. */
export const VAULT_TYPES = ['id', 'vehicle', 'health', 'home', 'work', 'other'] as const;
export type VaultType = (typeof VAULT_TYPES)[number];
export const RENEWAL_TYPES: VaultType[] = ['vehicle', 'health', 'home', 'work'];

/** A file kept with a document (encrypted in Google Drive), with the name it was added as. */
export interface VaultFile extends Attachment {
  name: string;
}

/** vaultDocs (V02/V04): everything here is encrypted in Firestore. */
export interface VaultDoc extends Shared {
  title: string;
  type: VaultType;
  number: string;
  issuedAt: number | null;
  expiresAt: number | null;
  /** Days before expiry to be reminded (each at 09:00); empty = no reminders. */
  remind: number[];
  files: VaultFile[];
}

/** notes (V05/V06): a Markdown page; it belongs to the records it links to. */
export interface Note extends Shared {
  title: string;
  body: string;
}

export const REMIND_CHOICES = [90, 60, 30, 14, 7, 1, 0];
export const DEFAULT_REMIND = [30, 7];
/** Next up (Today) lists documents expiring within this many days. */
export const NEXT_UP_DAYS = 60;

const DAY = 86_400_000;
/** Whole days from today to `at` (negative = past). */
export const daysLeft = (at: number, now: number) => Math.round((startOfDay(at) - startOfDay(now)) / DAY);

export const emptyDoc = (): VaultDoc => ({ title: '', type: 'id', number: '', issuedAt: null, expiresAt: null, remind: [...DEFAULT_REMIND], files: [], tags: [], links: [] });

/** Remind days in the order shown ("30 · 7 days"): largest first, no repeats. */
export const normRemind = (days: number[]) => [...new Set(days)].filter((d) => REMIND_CHOICES.includes(d)).sort((a, b) => b - a);

/** V01: documents with an expiry date (soonest first) and the others (by title). */
export function splitDocs<T extends { data: VaultDoc }>(docs: T[], locale?: string): { expiring: T[]; other: T[] } {
  const byTitle = (a: T, b: T) => a.data.title.localeCompare(b.data.title, locale);
  return {
    expiring: docs.filter((d) => d.data.expiresAt !== null).sort((a, b) => a.data.expiresAt! - b.data.expiresAt! || byTitle(a, b)),
    other: docs.filter((d) => d.data.expiresAt === null).sort(byTitle)
  };
}

/** Today's Next up: documents expiring within NEXT_UP_DAYS (or already expired), soonest first. */
export function dueDocs<T extends { data: VaultDoc }>(docs: T[], now: number, within = NEXT_UP_DAYS): T[] {
  return docs.filter((d) => d.data.expiresAt !== null && daysLeft(d.data.expiresAt, now) <= within).sort((a, b) => a.data.expiresAt! - b.data.expiresAt!);
}

/** Note title for lists: its title, else its first non-empty line. */
export const noteTitle = (n: Note) => n.title.trim() || n.body.split('\n').map((l) => l.replace(/^[#>*\-\s]+/, '').trim()).find(Boolean) || '';

/** Note sub line: the first body line that isn't the title. */
export function noteSnippet(n: Note): string {
  const lines = n.body.split('\n').map((l) => l.replace(/^[#>*\-\s]+/, '').trim()).filter(Boolean);
  const title = noteTitle(n);
  return lines.find((l) => l !== title) ?? '';
}
