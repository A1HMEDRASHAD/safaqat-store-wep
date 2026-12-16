/* منطق سلة نقي بلا DOM/Firebase: قابل للاختبار مباشرة بـ Node.
 * القواعد: سعر وحدة > 0 دائماً، كمية عدد صحيح >= 1، وسقف بالمخزون المعروف.
 * المخزون غير المعروف (لا حقل) = بلا سقف معلوم، لا نخترع رقماً. */

const STOCK_FIELDS = ["maxQty", "stock", "paperStock", "quantity", "inventory"];

/** سقف المخزون المعروف لعنصر، أو null إن لم يكن معروفاً. 0 يعني نفد. */
export function resolveStockCap(item) {
  if (!item || typeof item !== "object") return null;
  for (const field of STOCK_FIELDS) {
    const raw = item[field];
    if (raw === undefined || raw === null || raw === "") continue;
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
  }
  return null;
}

/** كمية صحيحة موجبة مقصوصة بسقف المخزون إن عُرف. */
export function clampQty(qty, cap) {
  let n = Math.floor(Number(qty) || 0);
  if (n < 1) n = 1;
  if (cap !== null && cap !== undefined) n = Math.min(n, Math.max(0, Math.floor(Number(cap) || 0)));
  return n;
}

/**
 * تنقية عنصر سلة وارد (إضافة/تخزين محلي/سحابي/إعادة طلب).
 * يرجع null إن كان السعر <= 0 أو المخزون المعروف صفراً أو بلا معرّف.
 */
export function sanitizeCartItem(item) {
  if (!item || typeof item !== "object" || !item.id) return null;
  const unitPrice = Number(item.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  const cap = resolveStockCap(item);
  if (cap === 0) return null;
  const type = item.type || "book";
  return {
    cartKey: item.cartKey || `${type}_${item.id}`,
    id: item.id,
    type,
    title: String(item.title || ""),
    categoryId: String(item.categoryId || ""),
    branchId: String(item.branchId || ""),
    unitPrice,
    image: typeof item.image === "string" ? item.image : "",
    qty: clampQty(item.qty ?? 1, cap),
    maxQty: cap,
    bundleId: typeof item.bundleId === "string" ? item.bundleId.slice(0, 200) : "",
    bundleTitle: typeof item.bundleTitle === "string" ? item.bundleTitle.slice(0, 300) : ""
  };
}

export function sanitizeCart(items) {
  if (!Array.isArray(items)) return [];
  const byKey = new Map();
  for (const raw of items) {
    const item = sanitizeCartItem(raw);
    if (!item) continue;
    const existing = byKey.get(item.cartKey);
    if (existing) {
      const cap = item.maxQty ?? existing.maxQty;
      byKey.set(item.cartKey, { ...existing, qty: clampQty(existing.qty + item.qty, cap), maxQty: cap });
    } else {
      byKey.set(item.cartKey, item);
    }
  }
  return Array.from(byKey.values());
}

/**
 * تحقق نهائي قبل إصدار الطلب بحساب مسجل.
 * stockById: خريطة اختيارية id -> مخزون حالي معروف من الكتالوج المحمّل.
 * يرجع { ok, items, subtotal, error } والعناصر منقاة ومقصوصة بالمخزون.
 */
export function validateCheckoutCart(cart, stockById = {}) {
  const items = [];
  for (const raw of Array.isArray(cart) ? cart : []) {
    const known = raw && Object.prototype.hasOwnProperty.call(stockById, raw.id)
      ? stockById[raw.id]
      : undefined;
    const item = sanitizeCartItem(
      known === undefined ? raw : { ...raw, maxQty: known }
    );
    if (!item) {
      return {
        ok: false,
        items: [],
        subtotal: 0,
        error: `«${String(raw?.title || "منتج")}» غير متاح للشراء حالياً (سعر أو مخزون غير صالح)، احذفه من السلة وحاول مجدداً.`
      };
    }
    items.push(item);
  }
  if (items.length === 0) {
    return { ok: false, items: [], subtotal: 0, error: "سلتك فارغة حالياً." };
  }
  const subtotal = Number(
    items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0).toFixed(2)
  );
  if (!(subtotal > 0)) {
    return { ok: false, items: [], subtotal: 0, error: "إجمالي الطلب غير صالح، راجع سلتك وحاول مجدداً." };
  }
  return { ok: true, items, subtotal, error: "" };
}

/** حقول هوية الطلب: حساب مسجل فقط، لا شراء كضيف (قرار الإدارة 2026-12-16). */
export function buildOrderIdentity(user, customer) {
  const name = String(customer?.name || "").trim();
  const phone = String(customer?.phone || "").trim();
  if (user?.uid) {
    return {
      isGuest: false,
      userId: user.uid,
      userEmail: String(user.email || "").toLowerCase(),
      customer: { ...customer, name, phone }
    };
  }
  return null;
}

/** اسم + هاتف صالحان لبيانات توصيل الطلب (والعنوان يتحقق منه نموذج التوصيل). */
export function isValidGuestContact(name, phone) {
  const digits = String(phone || "").replace(/[^\d]/g, "");
  return String(name || "").trim().length >= 2 && digits.length >= 7 && digits.length <= 15;
}
