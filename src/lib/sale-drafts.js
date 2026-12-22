export function emptySaleDraft(id) {
  return {
    id,
    cart: [],
    customer: "",
    payment: "Efectivo",
    mode: "internal",
    discount: 0,
    received: "",
    submission: null,
  };
}

export function readSaleDrafts(storage, key, fresh) {
  try {
    const data = JSON.parse(storage.getItem(key));
    const isDraft = (draft) =>
      draft && typeof draft.id === "string" && Array.isArray(draft.cart);
    return {
      active: isDraft(data?.active) ? { ...fresh, ...data.active } : fresh,
      parked: Array.isArray(data?.parked) ? data.parked.filter(isDraft) : [],
    };
  } catch {
    return { active: fresh, parked: [] };
  }
}

export function parkSale(book, fresh) {
  if (!book.active.cart.length || book.active.submission) return book;
  return {
    active: fresh,
    parked: [
      { ...book.active, parkedAt: new Date().toISOString() },
      ...book.parked,
    ],
  };
}

export function resumeSale(book, id) {
  const draft = book.parked.find((item) => item.id === id);
  if (!draft || book.active.submission) return book;
  const parked = book.parked.filter((item) => item.id !== id);
  if (book.active.cart.length)
    parked.unshift({ ...book.active, parkedAt: new Date().toISOString() });
  return { active: draft, parked };
}

export function removeCompletedDrafts(book, ids, fresh) {
  const parked = book.parked.filter((draft) => !ids.has(draft.id));
  const active = ids.has(book.active.id) ? fresh : book.active;
  if (active === book.active && parked.length === book.parked.length)
    return book;
  return { active, parked };
}
