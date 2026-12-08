import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useReady } from '../../app/session';
import type { LocalRecord } from '../../db/types';
import type { FinanceCategory, Person, Split, Subscription, Transaction } from '../../domain/money';

type Rec<T> = LocalRecord<T>;
const live = <T,>(rows: LocalRecord[] | undefined) => (rows ?? []).filter((r) => !r.deleted) as Rec<T>[];

export function useFinanceCategories() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.financeCategories.toArray(), [repo]);
  return useMemo(() => {
    const list = live<FinanceCategory>(rows).sort((a, b) => a.data.order - b.data.order);
    return {
      list,
      expense: list.filter((c) => c.data.kind === 'expense' && !c.data.archived),
      income: list.filter((c) => c.data.kind === 'income' && !c.data.archived),
      byId: new Map(list.map((c) => [c.id, c])),
      loaded: rows !== undefined
    };
  }, [rows]);
}

/** Transactions in [from, to), newest first. */
export function useTransactions(from: number, to: number) {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.transactions.where('data.occurredAt').between(from, to, true, false).toArray(), [repo, from, to]);
  return useMemo(() => live<Transaction>(rows).sort((a, b) => b.data.occurredAt - a.data.occurredAt), [rows]);
}

export function useAllTransactions() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.transactions.toArray(), [repo]);
  return useMemo(() => live<Transaction>(rows).sort((a, b) => b.data.occurredAt - a.data.occurredAt), [rows]);
}

/** One live record: undefined while loading, null when missing or deleted. */
function useOne<T>(table: 'transactions' | 'subscriptions' | 'splits', id: string | undefined) {
  const { repo } = useReady();
  const r = useLiveQuery(async () => (id ? ((await repo.db[table].get(id)) ?? null) : null), [repo, id, table]);
  return r === undefined ? undefined : r && !r.deleted ? (r as Rec<T>) : null;
}
export const useTransaction = (id: string | undefined) => useOne<Transaction>('transactions', id);
export const useSubscription = (id: string | undefined) => useOne<Subscription>('subscriptions', id);
export const useSplit = (id: string | undefined) => useOne<Split>('splits', id);

export function useSubscriptions() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.subscriptions.toArray(), [repo]);
  return useMemo(() => live<Subscription>(rows).sort((a, b) => a.data.nextChargeAt - b.data.nextChargeAt), [rows]);
}

export function useSplits() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.splits.toArray(), [repo]);
  return useMemo(() => live<Split>(rows).sort((a, b) => b.data.date - a.data.date), [rows]);
}

export function usePeople() {
  const { repo } = useReady();
  const rows = useLiveQuery(() => repo.db.people.toArray(), [repo]);
  return useMemo(() => {
    const list = live<Person>(rows).sort((a, b) => a.data.name.localeCompare(b.data.name));
    return { list, byId: new Map(list.map((p) => [p.id, p])) };
  }, [rows]);
}
