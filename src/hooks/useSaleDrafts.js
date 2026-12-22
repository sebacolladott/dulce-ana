import { useLayoutEffect, useRef, useState } from "react";
import { uuid } from "@/lib/uuid";
import {
  emptySaleDraft,
  parkSale,
  readSaleDrafts,
  removeCompletedDrafts,
  resumeSale,
} from "@/lib/sale-drafts";

const fresh = () => emptySaleDraft(uuid());

export function useSaleDrafts(scope) {
  const [book, setBook] = useState(() => ({ active: fresh(), parked: [] }));
  const current = useRef({ scope: null, book });
  const [storageError, setStorageError] = useState(false);

  useLayoutEffect(() => {
    if (!scope || current.current.scope === scope) return;
    const next = readSaleDrafts(localStorage, scope, fresh());
    current.current = { scope, book: next };
    setBook(next);
    setStorageError(false);
  }, [scope]);

  function change(update, mustSave = false) {
    if (!scope || current.current.scope !== scope) return false;
    const previous = current.current.book;
    const next = update(previous);
    if (next === previous) return true;
    try {
      localStorage.setItem(scope, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
      if (mustSave) return false;
    }
    current.current = { scope, book: next };
    setBook(next);
    return true;
  }

  const set = (field) => (value) =>
    change((state) => {
      if (
        (state.active.submission && field !== "submission") ||
        (state.active.sharing && field !== "sharing") ||
        (state.active.claiming && field !== "claiming")
      )
        return state;
      const active = state.active;
      const next = typeof value === "function" ? value(active[field]) : value;
      return { ...state, active: { ...active, [field]: next } };
    });

  return {
    ...book,
    storageError,
    set,
    park: () => change((state) => parkSale(state, fresh()), true),
    resume: (id) => change((state) => resumeSale(state, id), true),
    markSharing: (id) =>
      change(
        (state) => ({
          ...state,
          active: { ...state.active, id, sharing: true },
        }),
        true,
      ),
    importShared: (draft) =>
      change((state) => {
        if (
          state.active.id === draft.id ||
          state.parked.some((item) => item.id === draft.id)
        )
          return state;
        const parked = state.active.cart.length
          ? [
              { ...state.active, parkedAt: new Date().toISOString() },
              ...state.parked,
            ]
          : state.parked;
        return {
          active: { ...draft, claiming: true, wasShared: true },
          parked,
        };
      }, true),
    submit: (submission) =>
      change(
        (state) => ({
          ...state,
          active: { ...state.active, submission },
        }),
        true,
      ),
    finish: (id) =>
      change((state) => removeCompletedDrafts(state, new Set([id]), fresh())),
    fail: (id) =>
      change((state) =>
        state.active.id !== id
          ? state
          : {
              ...state,
              active: { ...state.active, submission: null },
            },
      ),
    reconcile: (sales) =>
      change((state) => {
        const ids = new Set(sales.map((sale) => sale.id));
        if (state.active.submission && ids.has(state.active.id))
          ids.delete(state.active.id);
        return removeCompletedDrafts(state, ids, fresh());
      }),
  };
}
