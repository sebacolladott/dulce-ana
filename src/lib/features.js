const essentialFeatures = new Set([
  "settings",
  "pos",
  "cash",
  "products",
  "invoices",
]);

export function isEssentialFeature(id, role) {
  return essentialFeatures.has(id) || (id === "cafe" && role === "waiter");
}

export function isFeatureEnabled(id, role, hiddenFeatures) {
  return isEssentialFeature(id, role) || !hiddenFeatures.has(id);
}

const prefix = "pan-hidden-features:";

export function featureStorageKey(userId) {
  return prefix + (userId ?? "local");
}

export function readHiddenFeatures(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
}
