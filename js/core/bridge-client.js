import { getFreshIdToken } from "./firebase-client.js";

export const BRIDGE_BASE_URL = "https://safaqat-bridge.a1hmedrashad.workers.dev";

/**
 * رفع صورة شخصية للمؤلف المرتبط عبر الجسر السحابي إلى خزنة safaqat-files
 */
export async function uploadAuthorAvatar(file) {
  const token = await getFreshIdToken();
  if (!token) throw new Error("يرجى تسجيل الدخول أولاً.");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "public/avatars");

  const res = await fetch(`${BRIDGE_BASE_URL}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || "تعذر رفع الصورة حالياً.");
  }
  return data;
}
