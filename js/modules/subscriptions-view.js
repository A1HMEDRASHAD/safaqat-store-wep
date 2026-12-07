import {
  db,
  collection,
  doc,
  getDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  increment,
  serverTimestamp
} from "../core/firebase-client.js";
import { uploadTransferReceipt } from "../core/bridge-client.js";
import {
  Store,
  ensurePaymentMethods,
  getAutoCouponFor,
  isVipSubscriber
} from "../core/store.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  openModal,
  closeModal,
  confirmAction,
  bindFormDraft,
  clearFormDraft,
  generateLongInvoiceCode,
  formatCurrency,
  formatDateArabic,
  normalizeWhatsAppNumber,
  printInvoiceDocument,
  updateSeoMeta
} from "../core/ui.js";

const SUB_ORDER_META = {
  pending_verification: { label: "جاري مراجعة الإيصال والتفعيل", cls: "badge-warning" },
  pending_whatsapp: { label: "بانتظار تأكيدك عبر واتساب", cls: "badge-info" },
  activated: { label: "تم التفعيل بنجاح!", cls: "badge-success" },
  rejected: { label: "مرفوض — راجع الملاحظة", cls: "badge-danger" }
};

let unsubMySubOrders = null;
let mySubOrders = [];

export function cleanup() {
  if (typeof unsubMySubOrders === "function") {
    unsubMySubOrders();
    unsubMySubOrders = null;
  }
}

export async function render(container, ctx) {
  cleanup();
  await ensurePaymentMethods();

  const appName = Store.labels.appName || "ص";
  const currency = Store.settings.currency || "ر.س";
  const salesOpen = Store.settings.siteSubscriptionSalesEnabled !== false;
  const extCenter = Store.branding.externalSubCenter || {};
  const vip = isVipSubscriber();
  const autoPkgCoupon = getAutoCouponFor(["packages"]);

  updateSeoMeta({
    title: `باقات الاشتراك في تطبيق ${appName} | ${Store.labels.siteName}`,
    description: `اشترك مباشرة من موقع ${Store.labels.siteName} واستمتع بقراءة كل الكتب في تطبيق ${appName} بلا حدود.`
  });

  const paintPage = () => {
    container.innerHTML = `
      <!-- الترويسة وحالة الاشتراك الحالي -->
      <section class="glass-card section-card ${vip ? "vip-shimmer-card" : ""}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div>
            <span class="badge ${vip ? "badge-vip" : "badge-brand"}" style="margin-bottom:8px;">
              <i data-lucide="crown" style="width:14px;height:14px;"></i>
              <span>${vip ? "أنت مشترك مميز حالياً" : `اشتراكات تطبيق «${escapeHtml(appName)}»`}</span>
            </span>
            <h1 style="font-size:1.5rem;">
              ${vip ? "رقّي اشتراكك أو مدّده بكل سهولة" : `اشترك هنا واقرأ في تطبيق «${escapeHtml(appName)}» على طول!`}
            </h1>
            <p class="text-muted" style="font-size:0.9rem;margin-top:4px;">
              ${vip
                ? `باقتك الحالية: <strong>${escapeHtml(Store.subscription?.packageName || "مفعّلة")}</strong> — صالحة لحد <strong>${Store.subscription?.expiresAt ? formatDateArabic(Store.subscription.expiresAt) : "مفتوح"}</strong>.`
                : `أول ما يتفعّل اشتراكك هنا، افتح تطبيق «${escapeHtml(appName)}» بنفس بريدك وهتلاقي كل الكتب مفتوحة لك تلقائياً.`
              }
            </p>
          </div>

          ${extCenter.enabled && extCenter.url ? `
            <a href="${escapeHtml(extCenter.url)}" target="_blank" rel="noopener" class="btn btn-dark">
              ${extCenter.iconUrl ? `<img src="${escapeHtml(extCenter.iconUrl)}" style="width:20px;height:20px;border-radius:5px;object-fit:contain;" alt="" />` : `<i data-lucide="external-link"></i>`}
              <span>الشراء عبر ${escapeHtml(extCenter.name || "مركز الاشتراكات")}</span>
            </a>
          ` : ""}
        </div>
      </section>

      <!-- تنبيه الخصم التلقائي للباقات إن وُجد -->
      ${autoPkgCoupon ? `
        <div class="glass-card section-card" style="padding:13px 16px;border-color:rgba(21,128,61,0.3);background:var(--success-soft);color:var(--success);display:flex;align-items:center;gap:10px;">
          <i data-lucide="sparkles"></i>
          <strong>${escapeHtml(autoPkgCoupon.autoMessage || `هدية ليك! خصم تلقائي ${autoPkgCoupon.type === "percent" ? `${autoPkgCoupon.value}%` : formatCurrency(autoPkgCoupon.value, currency)} هيتطبّق أول ما تختار باقتك.`)}</strong>
        </div>
      ` : ""}

      <!-- بطاقات الباقات بالخصومات -->
      ${!salesOpen ? `
        <div class="glass-card empty-state">
          <i data-lucide="pause-circle"></i>
          <p>الاشتراك المباشر عبر الموقع متوقف مؤقتاً حالياً.</p>
        </div>
      ` : Store.packages.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="crown"></i>
          <p>لسّه مفيش باقات متاحة حالياً، راجعنا قريب!</p>
        </div>
      ` : `
        <div class="cards-grid">
          ${Store.packages.map((pkg) => {
            const hasDisc = pkg.oldPrice && Number(pkg.oldPrice) > Number(pkg.price || 0);
            const pct = hasDisc ? Math.round(((pkg.oldPrice - pkg.price) / pkg.oldPrice) * 100) : 0;
            return `
              <article class="glass-card section-card ${pkg.isPopular ? "vip-shimmer-card" : ""}" style="display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:1.15rem;">${escapeHtml(pkg.name)}</strong>
                  <div style="display:flex;gap:5px;">
                    ${pkg.isPopular ? `<span class="badge badge-vip">الأكثر طلباً</span>` : ""}
                    ${hasDisc ? `<span class="discount-ribbon-anim">خصم ${pct}%</span>` : ""}
                  </div>
                </div>

                <div>
                  <span style="font-size:1.8rem;font-weight:800;color:var(--brand-600);">${formatCurrency(pkg.price || 0, currency)}</span>
                  ${hasDisc ? `<span class="price-old" style="font-size:0.95rem;">${formatCurrency(pkg.oldPrice, currency)}</span>` : ""}
                  <span class="text-muted" style="font-size:0.85rem;"> / ${pkg.durationDays} يوم</span>
                </div>

                ${pkg.promoTagline ? `<p class="text-brand" style="font-size:0.86rem;font-weight:600;">${escapeHtml(pkg.promoTagline)}</p>` : ""}

                <div style="display:flex;flex-direction:column;gap:7px;">
                  <div style="display:flex;align-items:center;gap:7px;font-size:0.88rem;">
                    <i data-lucide="smartphone" style="width:16px;height:16px;color:var(--brand-500);"></i>
                    <span>تشتغل معاك على <strong>${pkg.maxDevices || 5} أجهزة</strong></span>
                  </div>
                  ${(pkg.features || []).map((ft) => `
                    <div style="display:flex;align-items:center;gap:7px;font-size:0.88rem;">
                      <i data-lucide="check-circle-2" style="width:16px;height:16px;color:var(--success);flex-shrink:0;"></i>
                      <span>${escapeHtml(ft)}</span>
                    </div>
                  `).join("")}
                </div>

                <div style="margin-top:auto;padding-top:10px;">
                  <button type="button" class="btn btn-primary btn-block" data-choose-pkg="${escapeHtml(pkg.id)}">
                    <i data-lucide="crown"></i>
                    <span>${vip ? "اختار الباقة دي" : "اشترك في الباقة دي"}</span>
                  </button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      `}

      <!-- متابعة طلبات اشتراك العميل لحظياً -->
      ${Store.user && mySubOrders.length > 0 ? `
        <section class="glass-card section-card">
          <h2 class="section-title" style="margin-bottom:12px;"><i data-lucide="history"></i><span>متابعة طلبات اشتراكك (${mySubOrders.length})</span></h2>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${mySubOrders.map((ord) => {
              const st = SUB_ORDER_META[ord.status] || { label: ord.status || "قيد المراجعة", cls: "badge-neutral" };
              const code = String(ord.ticketCode || ord.id.slice(0, 10)).replace(/^#/, "");
              return `
                <div style="padding:13px;border-radius:var(--radius-md);background:rgba(255,255,255,0.82);border:1px solid var(--glass-border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <div>
                    <strong class="ltr-text">${escapeHtml(code)}</strong>
                    <div class="text-muted" style="font-size:0.83rem;">
                      ${escapeHtml(ord.packageName || "")} ← <span class="ltr-text">${escapeHtml(ord.targetEmail || "")}</span>
                    </div>
                    ${ord.adminNote ? `<div class="text-brand" style="font-size:0.8rem;margin-top:3px;">ملاحظة الإدارة: ${escapeHtml(ord.adminNote)}</div>` : ""}
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="badge ${st.cls}">${st.label}</span>
                    <button type="button" class="btn btn-ghost btn-sm" data-pdf-subord="${ord.id}">
                      <i data-lucide="printer"></i><span>PDF</span>
                    </button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>
      ` : ""}
    `;

    container.querySelectorAll("[data-choose-pkg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!Store.user) {
          return ctx.promptLogin("سجّل دخولك الأول بجوجل عشان نربط اشتراكك بحسابك وتقدر تتابع تفعيله.");
        }
        const pkg = Store.packages.find((p) => p.id === btn.getAttribute("data-choose-pkg"));
        if (pkg) openSubscribeFlowModal(pkg, autoPkgCoupon);
      });
    });

    container.querySelectorAll("[data-pdf-subord]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ord = mySubOrders.find((o) => o.id === btn.getAttribute("data-pdf-subord"));
        if (ord) printInvoiceDocument(buildSubscriptionPdfHtml(ord));
      });
    });

    refreshIcons(container);
  };

  paintPage();

  // متابعة لحظية لحالة طلبات اشتراك المستخدم
  if (Store.user) {
    const q = query(collection(db, "subscription_orders"), where("userId", "==", Store.user.uid));
    unsubMySubOrders = onSnapshot(q, (snap) => {
      mySubOrders = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      paintPage();
    }, () => {});
  }
}

/**
 * نافذة إتمام الاشتراك: البريد المستفيد + الكوبون + طرق التحويل ونسخ الحساب + رفع الإيصال + الحفظ التلقائي للمسودة
 */
function openSubscribeFlowModal(pkg, autoCoupon) {
  const currency = Store.settings.currency || "ر.س";
  const myEmail = (Store.user?.email || "").toLowerCase();
  const draftKey = `sub_flow_${pkg.id}`;

  let activeCoupon = autoCoupon || null;
  let selectedBankId = Store.paymentMethods[0]?.id || "";
  let receiptUrl = "";
  let receiptKey = "";

  const computeTotals = () => {
    const base = Number(pkg.price || 0);
    if (!activeCoupon) return { base, discount: 0, total: base };
    let discount = activeCoupon.type === "percent"
      ? (base * Number(activeCoupon.value || 0)) / 100
      : Math.min(base, Number(activeCoupon.value || 0));
    discount = Number(Math.min(base, discount).toFixed(2));
    return { base, discount, total: Math.max(0, Number((base - discount).toFixed(2))) };
  };

  const renderBankDetailsHtml = (bank) => {
    if (!bank) return `<p class="text-muted">تواصل معنا عبر واتساب لمعرفة بيانات التحويل.</p>`;
    return `
      <div style="padding:12px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${bank.iconUrl ? `<img src="${escapeHtml(bank.iconUrl)}" style="width:36px;height:36px;border-radius:9px;object-fit:contain;background:#fff;padding:3px;" alt="" />` : `<i data-lucide="landmark" style="color:var(--brand-500);"></i>`}
          <strong>${escapeHtml(bank.bankName)}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
          <span>المستفيد: <strong>${escapeHtml(bank.accountHolder || "")}</strong></span>
          <button type="button" class="btn btn-ghost btn-sm" data-copy-val="${escapeHtml(bank.accountHolder || "")}"><i data-lucide="copy"></i><span>نسخ</span></button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
          <span>رقم الحساب: <strong class="ltr-text">${escapeHtml(bank.accountNumber || "")}</strong></span>
          <button type="button" class="btn btn-primary btn-sm" data-copy-val="${escapeHtml(bank.accountNumber || "")}"><i data-lucide="copy"></i><span>نسخ</span></button>
        </div>
        ${bank.iban ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
            <span>IBAN: <strong class="ltr-text">${escapeHtml(bank.iban)}</strong></span>
            <button type="button" class="btn btn-primary btn-sm" data-copy-val="${escapeHtml(bank.iban)}"><i data-lucide="copy"></i><span>نسخ</span></button>
          </div>
        ` : ""}
        ${bank.instructions ? `<small class="text-muted">${escapeHtml(bank.instructions)}</small>` : ""}
      </div>
    `;
  };

  const t = computeTotals();

  openModal({
    title: `الاشتراك في ${pkg.name}`,
    icon: "crown",
    size: "lg",
    bodyHtml: `
      <div id="sub-flow-root" class="form-grid">
        <!-- اختيار البريد المستفيد (الحالي أو بريد آخر) -->
        <div class="form-group full-span" style="padding:12px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <label class="form-label">تحب نفعّل الاشتراك على بريدك المسجل ولا بريد تاني؟</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <label class="pill-btn active" id="lbl-em-mine" style="cursor:pointer;">
              <input type="radio" name="sub-em-mode" value="mine" checked style="display:none;" />
              <span>بريدي الحالي (${escapeHtml(myEmail)})</span>
            </label>
            <label class="pill-btn" id="lbl-em-other" style="cursor:pointer;">
              <input type="radio" name="sub-em-mode" value="other" style="display:none;" />
              <span>بريد تاني (هدية أو حساب تاني)</span>
            </label>
          </div>
          <input type="email" id="sub-other-email" class="form-control ltr-text hidden" style="margin-top:8px;" placeholder="اكتب البريد المطلوب تفعيل الاشتراك عليه..." />
        </div>

        <div class="form-group">
          <label class="form-label">اسمك *</label>
          <input type="text" id="sub-cust-name" class="form-control" value="${escapeHtml(Store.user?.displayName || "")}" />
        </div>
        <div class="form-group">
          <label class="form-label">رقم جوالك / واتساب *</label>
          <input type="tel" id="sub-cust-phone" class="form-control ltr-text" placeholder="9665XXXXXXXX" />
        </div>

        <!-- كوبون خصم للباقة -->
        <div class="form-group full-span">
          <label class="form-label">كوبون خصم (اختياري)</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="sub-cp-input" class="form-control ltr-text" placeholder="لو معاك كود خصم اكتبه هنا..." />
            <button type="button" id="btn-sub-cp-apply" class="btn btn-dark">تطبيق</button>
          </div>
          <div id="sub-price-summary" style="margin-top:8px;padding:10px 14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.85);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span id="sub-cp-note" style="font-size:0.84rem;color:var(--success);">
              ${activeCoupon ? escapeHtml(activeCoupon.autoMessage || `اتطبّق خصم ${activeCoupon.code} تلقائياً!`) : `الباقة لمدة ${pkg.durationDays} يوماً`}
            </span>
            <strong id="sub-final-price" class="text-brand" style="font-size:1.15rem;">المطلوب: ${formatCurrency(t.total, currency)}</strong>
          </div>
        </div>

        <!-- اختيار البنك أو المحفظة -->
        ${Store.paymentMethods.length > 0 ? `
          <div class="form-group full-span">
            <label class="form-label">اختار طريقة التحويل المناسبة لك *</label>
            <div class="pills-strip" id="sub-banks-pills">
              ${Store.paymentMethods.map((m) => `
                <button type="button" class="pill-btn ${m.id === selectedBankId ? "active" : ""}" data-pick-bank="${escapeHtml(m.id)}">
                  ${m.iconUrl ? `<img src="${escapeHtml(m.iconUrl)}" style="width:18px;height:18px;border-radius:4px;object-fit:contain;" alt="" />` : `<i data-lucide="landmark"></i>`}
                  <span>${escapeHtml(m.bankName)}</span>
                </button>
              `).join("")}
            </div>
            <div id="sub-bank-details-box" style="margin-top:8px;">
              ${renderBankDetailsHtml(Store.paymentMethods.find((m) => m.id === selectedBankId))}
            </div>
          </div>
        ` : ""}

        <!-- رفع صورة إيصال التحويل -->
        <div class="form-group full-span">
          <label class="form-label">ارفع صورة إيصال التحويل ${Store.paymentMethods.length > 0 ? "*" : "(اختياري)"}</label>
          <input type="file" id="sub-receipt-file" accept="image/*" class="form-control" />
          <small id="sub-receipt-status" class="text-muted">بياناتك بتتحفظ مؤقتاً تلقائياً عشان لو رحت تطبيق البنك ورجعت تلاقيها زي ما هي.</small>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-sf-cancel">إلغاء</button>
      <button type="button" class="btn btn-primary" id="btn-sf-submit">
        <i data-lucide="check-circle"></i><span>إصدار فاتورة الاشتراك</span>
      </button>
    `
  });

  bindFormDraft(draftKey, document.getElementById("sub-flow-root"));

  const bindCopyBtns = (scopeEl) => {
    scopeEl.querySelectorAll("[data-copy-val]").forEach((b) => {
      b.addEventListener("click", async () => {
        const val = b.getAttribute("data-copy-val");
        await navigator.clipboard?.writeText(val).catch(() => {});
        showToast("اتنسخ الرقم! تقدر تلصقه في تطبيق البنك.", "success");
      });
    });
  };
  bindCopyBtns(document.getElementById("sub-flow-root"));

  // تبديل البريد الحالي أو بريد آخر
  const lblMine = document.getElementById("lbl-em-mine");
  const lblOther = document.getElementById("lbl-em-other");
  const otherInp = document.getElementById("sub-other-email");
  lblMine.onclick = () => {
    lblMine.classList.add("active");
    lblOther.classList.remove("active");
    otherInp.classList.add("hidden");
  };
  lblOther.onclick = () => {
    lblOther.classList.add("active");
    lblMine.classList.remove("active");
    otherInp.classList.remove("hidden");
    otherInp.focus();
  };

  // تبديل البنك المختار
  document.querySelectorAll("[data-pick-bank]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedBankId = btn.getAttribute("data-pick-bank");
      document.querySelectorAll("[data-pick-bank]").forEach((x) => x.classList.toggle("active", x === btn));
      const box = document.getElementById("sub-bank-details-box");
      const bank = Store.paymentMethods.find((m) => m.id === selectedBankId);
      box.innerHTML = renderBankDetailsHtml(bank);
      bindCopyBtns(box);
      refreshIcons(box);
    });
  });

  // تطبيق كوبون للباقة
  document.getElementById("btn-sub-cp-apply").onclick = async () => {
    const code = document.getElementById("sub-cp-input").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!code) return showToast("اكتب رمز الكوبون الأول.", "warning");
    const snap = await getDoc(doc(db, "coupons", code)).catch(() => null);
    if (!snap?.exists()) return showToast("الكوبون ده مش موجود.", "danger");
    const cp = { code: snap.id, ...snap.data() };
    if (cp.active === false || (cp.expiresAt && Date.parse(cp.expiresAt) <= Date.now())) {
      return showToast("الكوبون ده منتهي أو موقوف.", "danger");
    }
    if (cp.scope !== "packages" && cp.scope !== "all") {
      return showToast("الكوبون ده للكتب مش لباقات الاشتراك.", "warning");
    }
    activeCoupon = cp;
    const nt = computeTotals();
    document.getElementById("sub-cp-note").textContent = `اتطبّق كوبون ${cp.code} (وفرت ${formatCurrency(nt.discount, currency)})`;
    document.getElementById("sub-final-price").textContent = `المطلوب: ${formatCurrency(nt.total, currency)}`;
    showToast("اتطبّق خصم الكوبون!", "success");
  };

  // رفع الإيصال
  document.getElementById("sub-receipt-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = document.getElementById("sub-receipt-status");
    st.textContent = "جاري رفع صورة الإيصال...";
    try {
      const res = await uploadTransferReceipt(file);
      receiptUrl = res.url;
      receiptKey = res.key;
      st.innerHTML = `<span style="color:var(--success);font-weight:700;">اترفع الإيصال بنجاح! تقدر تكمل دلوقتي.</span>`;
    } catch (err) {
      st.textContent = err.message;
      showToast(err.message, "danger");
    }
  });

  document.getElementById("btn-sf-cancel").onclick = closeModal;
  document.getElementById("btn-sf-submit").onclick = async () => {
    const useOther = lblOther.classList.contains("active");
    const targetEmail = (useOther ? otherInp.value.trim() : myEmail).toLowerCase();
    const customerName = document.getElementById("sub-cust-name").value.trim();
    const customerPhone = document.getElementById("sub-cust-phone").value.trim();

    if (!targetEmail || !targetEmail.includes("@")) return showToast("اكتب البريد الإلكتروني المطلوب بشكل صحيح.", "warning");
    if (!customerName || !customerPhone) return showToast("اكتب اسمك ورقم الجوال للتواصل.", "warning");
    if (Store.paymentMethods.length > 0 && !receiptUrl) {
      return showToast("يرجى رفع صورة إيصال التحويل البنكي أولاً لإتمام الاشتراك.", "warning");
    }

    const totals = computeTotals();
    const ok = await confirmAction({
      title: "إصدار فاتورة الاشتراك",
      message: `تأكيد طلب باقة «${pkg.name}» للحساب (${targetEmail}) بمبلغ ${formatCurrency(totals.total, currency)}؟`
    });
    if (!ok) return;

    const btn = document.getElementById("btn-sf-submit");
    btn.disabled = true;

    const bank = Store.paymentMethods.find((m) => m.id === selectedBankId);
    const ticketCode = generateLongInvoiceCode("SFQ-SUB");
    const payload = {
      ticketCode,
      userId: Store.user.uid,
      userEmail: myEmail,
      targetEmail,
      customerName,
      customerPhone,
      packageId: pkg.id,
      packageName: pkg.name,
      durationDays: Number(pkg.durationDays || 30),
      maxDevices: Number(pkg.maxDevices || 5),
      subtotal: totals.base,
      discount: totals.discount,
      couponCode: activeCoupon?.code || "",
      total: totals.total,
      paymentMethodId: bank?.id || "",
      paymentMethodName: bank?.bankName || "تحويل مباشر",
      receiptUrl,
      receiptKey,
      status: receiptUrl ? "pending_verification" : "pending_whatsapp",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      const ref = await addDoc(collection(db, "subscription_orders"), payload);
      if (activeCoupon?.code) {
        updateDoc(doc(db, "coupons", activeCoupon.code), { usedCount: increment(1) }).catch(() => {});
      }
      clearFormDraft(draftKey);
      closeModal();
      openSubscriptionSuccessModal({ id: ref.id, ...payload, createdAt: new Date() });
    } catch (err) {
      btn.disabled = false;
      showToast(err?.message || "حصل خطأ أثناء حفظ الطلب.", "danger");
    }
  };
}

function openSubscriptionSuccessModal(ord) {
  const salesDigits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");
  const currency = Store.settings.currency || "ر.س";
  const msg = encodeURIComponent(
    `السلام عليكم، أرسلت طلب اشتراك جديد من ${Store.labels.siteName}\n` +
    `رقم تذكرة الاشتراك: ${ord.ticketCode}\n` +
    `البريد المستفيد: ${ord.targetEmail}\n` +
    `الباقة: ${ord.packageName} (${ord.durationDays} يوم)\n` +
    `المبلغ: ${formatCurrency(ord.total, currency)}\n` +
    `وسيلة التحويل: ${ord.paymentMethodName}\n` +
    `تم رفع صورة الإيصال في الموقع، أرجو المراجعة والتفعيل.`
  );

  openModal({
    title: `فاتورة الاشتراك ${ord.ticketCode}`,
    icon: "check-circle-2",
    bodyHtml: `
      <div style="text-align:center;padding:6px 0;">
        <p style="font-weight:700;font-size:1rem;">وصلنا طلب اشتراكك والإيصال بنجاح!</p>
        <p class="text-muted" style="margin-top:6px;">
          ابعت التذكرة على واتساب دلوقتي عشان الموظف يراجع الحوالة ويفعّل الاشتراك لحسابك (<strong class="ltr-text">${escapeHtml(ord.targetEmail)}</strong>) في أسرع وقت:
        </p>
      </div>

      ${salesDigits ? `
        <a href="https://wa.me/${salesDigits}?text=${msg}" target="_blank" rel="noopener" class="btn btn-success btn-lg btn-block">
          <i data-lucide="message-circle"></i>
          <span>أرسل التذكرة على واتساب للتفعيل السريع</span>
        </a>
      ` : ""}

      <button type="button" id="btn-sub-print-pdf" class="btn btn-ghost btn-block">
        <i data-lucide="printer"></i><span>احفظ فاتورة واتفاقية الاشتراك PDF</span>
      </button>
    `
  });

  document.getElementById("btn-sub-print-pdf")?.addEventListener("click", () => {
    printInvoiceDocument(buildSubscriptionPdfHtml(ord));
  });
}

function buildSubscriptionPdfHtml(ord) {
  const currency = Store.settings.currency || "ر.س";
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const appName = Store.labels.appName || "ص";
  const brandColor = Store.branding.primaryColor || "#C62828";
  const logoUrl = Store.branding.logoUrl || "";
  const code = String(ord.ticketCode || ord.id.slice(0, 12)).replace(/^#/, "");

  return `
    <div dir="rtl" style="max-width:780px;margin:0 auto;border:1px solid #E5DFDD;border-radius:18px;overflow:hidden;font-family:'IBM Plex Sans Arabic',sans-serif;">
      <div style="background:${brandColor};color:#fff;padding:24px 28px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:14px;">
          ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" style="height:44px;width:auto;object-fit:contain;" />` : ""}
          <div>
            <h1 style="font-size:19px;margin:0;color:#fff;">${escapeHtml(siteName)}</h1>
            <div style="font-size:12px;opacity:0.9;">وثيقة وفاتورة اشتراك رقمي — تطبيق ${escapeHtml(appName)}</div>
          </div>
        </div>
        <div style="text-align:left;">
          <div style="font-size:16px;font-weight:800;" dir="ltr">${escapeHtml(code)}</div>
          <div style="font-size:12px;">${formatDateArabic(ord.createdAt)}</div>
        </div>
      </div>

      <div style="padding:24px 28px;font-size:13.5px;line-height:2;">
        <div style="background:#FAF7F5;border:1px solid #EFE7E4;border-radius:12px;padding:14px;margin-bottom:18px;">
          <div><strong>اسم المشترك:</strong> ${escapeHtml(ord.customerName || "—")} | <strong>الجوال:</strong> <span dir="ltr">${escapeHtml(ord.customerPhone || "—")}</span></div>
          <div><strong>البريد المستفيد من التفعيل:</strong> <span dir="ltr" style="color:${brandColor};font-weight:700;">${escapeHtml(ord.targetEmail || "—")}</span></div>
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <thead>
            <tr style="background:#FAF7F5;border-bottom:2px solid ${brandColor};">
              <th style="padding:10px;text-align:right;">الباقة</th>
              <th style="padding:10px;text-align:center;">المدة</th>
              <th style="padding:10px;text-align:center;">الأجهزة</th>
              <th style="padding:10px;text-align:left;">المبلغ</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom:1px solid #EFE7E4;">
              <td style="padding:10px;font-weight:700;">${escapeHtml(ord.packageName || "")}</td>
              <td style="padding:10px;text-align:center;">${ord.durationDays || 30} يوم</td>
              <td style="padding:10px;text-align:center;">${ord.maxDevices || 5} أجهزة</td>
              <td style="padding:10px;text-align:left;font-weight:700;">${formatCurrency(ord.total || 0, currency)}</td>
            </tr>
          </tbody>
        </table>

        <div style="font-size:12px;color:#6B6060;border-top:1px solid #EFE7E4;padding-top:12px;">
          <strong>شروط التفعيل:</strong> يُفعّل الاشتراك فور مراجعة إيصال التحويل البنكي (${escapeHtml(ord.paymentMethodName || "")})، ويصبح متاحاً تلقائياً عند الدخول بنفس البريد في تطبيق «${escapeHtml(appName)}».
        </div>
      </div>
    </div>
  `;
}
