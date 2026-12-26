import { STORAGE_ZONES, type FridgeItem, type ShoppingItem, type StorageZone } from "@/types/kitchen";
import { inferDefaultStorageZone, isNonStockableMisc } from "./dict/ingredients";

export function canStock(item: ShoppingItem): boolean {
  return !item.isStaple && !item.nonStockable && !isNonStockableMisc(item.standardName);
}

export function suggestedZone(
  item: ShoppingItem,
  existing: FridgeItem | undefined,
  picks: Record<StorageZone, string[]>,
): StorageZone {
  return existing?.zone
    ?? STORAGE_ZONES.find(zone => picks[zone]?.includes(item.standardName))
    ?? inferDefaultStorageZone(item.standardName, item.category);
}

// Editing a free-form quantity must not leave a stale numeric value for restocking.
export function shoppingAmount(displayAmount: string) {
  const match = displayAmount.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z\u4e00-\u9fa5]*)$/);
  return { displayAmount, totalAmount: match ? Number(match[1]) : null, unit: match?.[2] ?? "" };
}

// Offline counterpart of the server transaction. Keep the original expiry
// and urgency. Only add numbers when the units are the same.
export function putInFridge(
  item: ShoppingItem, existing: FridgeItem | undefined, zone: StorageZone, id: string,
): FridgeItem {
  const amount = item.displayAmount === "适量" ? null : item.displayAmount;
  const stock = existing ?? { id, standardName: item.standardName, category: item.category, urgent: false };
  const result: FridgeItem = { ...stock, zone };
  if (!amount) return result;

  // Earlier restocks recorded quantities such as "3个" in the note only.
  const oldAmount = shoppingAmount(existing?.note?.trim() || "");
  const newAmount = shoppingAmount(amount.trim());
  const quantity = oldAmount.totalAmount ?? existing?.quantity;
  const unit = oldAmount.totalAmount != null ? oldAmount.unit : existing?.unit || "";
  const added = newAmount.totalAmount ?? item.totalAmount;
  const addedUnit = newAmount.totalAmount != null ? newAmount.unit : item.unit;
  const prior = quantity != null ? `${quantity}${unit}` : "";
  const note = existing?.note || prior;
  if (quantity != null && added != null && unit === addedUnit) {
    result.quantity = Number((quantity + added).toFixed(6));
    result.unit = unit || null;
    if (oldAmount.totalAmount != null || !existing?.note) {
      return { ...result, note: `${result.quantity}${unit}` };
    }
  } else if (!note) {
    result.quantity = added ?? null;
    result.unit = addedUnit || null;
  } else {
    result.quantity = null;
    result.unit = null;
  }
  result.note = [note, amount].filter(Boolean).join(" + ");
  return result;
}
