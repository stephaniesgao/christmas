const KEY = 'havenfall.inventory.v1';
const KINDS = ['red', 'gold', 'blue', 'cane', 'flake'];
export function cleanInventory(value) {
  const ornaments = Object.fromEntries(KINDS.map(kind => [kind,
    Number.isInteger(value?.ornaments?.[kind]) ? Math.max(0, Math.min(9999, value.ornaments[kind])) : 0]));
  const keepsakes = Array.isArray(value?.keepsakes) ? [...new Set(value.keepsakes.filter(i => Number.isInteger(i) && i >= 0 && i < 8))] : [];
  return { ornaments, keepsakes };
}
export function loadInventory(storage) {
  try { return cleanInventory(JSON.parse((storage || globalThis.localStorage).getItem(KEY) || '{}')); }
  catch { return cleanInventory(null); }
}
export function saveInventory(value, storage) {
  try { (storage || globalThis.localStorage).setItem(KEY, JSON.stringify(cleanInventory(value))); }
  catch { /* The game remains playable when browser storage is unavailable. */ }
}
