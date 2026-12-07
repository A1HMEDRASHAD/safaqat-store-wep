import { getFreshIdToken } from "./firebase-client.js";

export const BRIDGE_BASE_URL = "https://safaqat-bridge.a1hmedrashad.workers.dev";

async function postFile(file, folder) {
  const token = await getFreshIdToken();
  if (!token) throw new Error("سجّل دخولك الأول عشان تقدر ترفع الصورة.");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);

  const res = await fetch(`${BRIDGE_BASE_URL}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.message || `تعذر رفع الصورة (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function uploadAuthorMedia(file) {
  return await postFile(file, "public/avatars");
}

/**
 * رفع صورة إيصال التحويل البنكي للاشتراكات
 */
export async function uploadTransferReceipt(file) {
  try {
    return await postFile(file, "public/receipts");
  } catch (err) {
    // في حال لم يُضف مجلد receipts بعد في قائمة الجسر، يرفع بأمان إلى مجلد الصور العام
    if (err.status === 400 || err.status === 403) {
      return await postFile(file, "public/avatars");
    }
    throw err;
  }
}
