/* دوال نقية بلا DOM/Firebase: تعقيم الروابط والأعداد، قابلة للاختبار مباشرة بـ Node. */

/**
 * رابط خارجي آمن: https فقط. أي بروتوكول آخر (javascript:/data:/http:) يرجع فارغاً
 * حتى لا يتحول حقل قابل للتحرير في Firestore إلى XSS أو رابط خبيث.
 */
export function safeUrl(url) {
  const raw = String(url ?? "").trim();
  if (!raw) return "";
  if (raw === "./assets/author-default-avatar.svg" || raw === "./assets/author-default-banner.svg") return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") return parsed.href;
    // صور المؤلف/البانر الافتراضية المولّدة داخل المشروع فقط
    if (raw.startsWith("data:image/svg+xml;charset=utf-8,") && !/%3Cscript/i.test(raw)) return raw;
    return "";
  } catch {
    return "";
  }
}

/** عدد آمن للطباعة داخل HTML: نص خبيث في حقل رقمي يصبح 0 لا markup. */
export function safeCount(value) {
  return Math.max(0, Math.floor(Number(value) || 0));
}

/**
 * تنقية إيموجي عند العرض فقط (نبذات كتب مستوردة قديمة): لا تعدّل البيانات
 * الأصلية في Firestore، وتترك العربية والأرقام وعلامات الترقيم والأسهم.
 */
export function stripEmoji(text) {
  return String(text ?? "")
    .replace(/[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .trim();
}
