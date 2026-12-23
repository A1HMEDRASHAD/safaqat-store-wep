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
import {
  uploadTransferReceipt, requestInvoiceEmail, createOnlinePaymentSession,
  createSubscriptionOrderViaBridge, createTrialViaBridge, previewCouponViaBridge
} from "../core/bridge-client.js";
import { calculateCouponTotals, couponWindowError } from "../core/coupon-logic.js";
import { saadPackagePath, saadOpenInAppUrl } from "../core/links.js";
import { orderCurrencySymbol } from "../core/currency.js";
import { invoiceEmailOutcomeText } from "../core/invoice-email.js";
import { buildSubscriptionWhatsAppText } from "../core/checkout-messages.js";
import { invoiceNumberOf } from "../core/invoice-number.js";
import { canPayOnline, onlinePaymentChoiceHtml, ONLINE_PAYMENT_LABEL } from "../core/online-payment.js";
import {
  Store,
  ensurePaymentMethods,
  getAutoCouponFor,
  isVipSubscriber,
  feature
} from "../core/store.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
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
  updateSeoMeta,
  runButtonAction,
  triggerActionBurst,
  buildOfficialPdfTemplate
} from "../core/ui.js";

const SUB_ORDER_META = {
  pending_verification: {
    label: "جاري مراجعة الإيصال والتفعيل",
    cls: "badge-warning",
    icon: "clock",
    stepIdx: 1
  },
  pending_payment: {
    label: "بانتظار الدفع الإلكتروني",
    cls: "badge-warning",
    icon: "credit-card",
    stepIdx: 1
  },
  pending_whatsapp: {
    label: "بانتظار تأكيد الطلب عبر واتساب",
    cls: "badge-info",
    icon: "message-circle",
    stepIdx: 0
  },
  activated: {
    label: "تم التفعيل بنجاح",
    cls: "badge-success",
    icon: "check-circle-2",
    stepIdx: 2
  },
  rejected: {
    label: "مرفوض — راجع الملاحظة",
    cls: "badge-danger",
    icon: "x-circle",
    stepIdx: -1
  }
};

const SUB_STEPS = [
  { label: "إصدار الطلب", icon: "file-check-2" },
  { label: "مراجعة الحوالة", icon: "shield-check" },
  { label: "التفعيل الفوري", icon: "crown" }
];

const MAX_RECEIPT_SIZE_BYTES = 8 * 1024 * 1024;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let unsubMySubOrders = null;
let mySubOrders = [];
let trackedUid = null;

export function cleanup() {
  if (typeof unsubMySubOrders === "function") {
    unsubMySubOrders();
    unsubMySubOrders = null;
  }
}

function getRemainingDays(expiresAt) {
  if (!expiresAt) return null;
  const ms = Date.parse(expiresAt) - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return 0;
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}


function buildSubWhatsAppUrl(ord) {
  const salesDigits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");
  if (!salesDigits) return "";
  const currency = orderCurrencySymbol(ord, Store.settings.currency || "ج.م");
  const text = buildSubscriptionWhatsAppText(ord, {
    siteName: Store.labels.siteName,
    money: (n) => formatCurrency(n, currency)
  });
  return `https://wa.me/${salesDigits}?text=${encodeURIComponent(text)}`;
}

export async function render(container, ctx) {
  cleanup();

  const currentUid = Store.user?.uid || null;
  if (trackedUid !== currentUid) {
    mySubOrders = [];
    trackedUid = currentUid;
  }

  if (!Store.paymentMethodsLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:170px;"></div>
        <div class="cards-grid">
          <div class="skeleton-block" style="height:330px;"></div>
          <div class="skeleton-block" style="height:330px;"></div>
          <div class="skeleton-block" style="height:330px;"></div>
        </div>
      </div>
    `;
  }

  await ensurePaymentMethods();
  if (ctx.isStale?.() || !container.isConnected) return;

  const appName = Store.labels.appName || "SAAD";
  const currency = Store.settings.currency || "ج.م";
  const salesOpen = feature("store.subscriptions");
  const extCenter = Store.branding.externalSubCenter || {};
  const vip = isVipSubscriber();
  const remainingDays = vip ? getRemainingDays(Store.subscription?.expiresAt) : null;
  const autoPkgCoupon = getAutoCouponFor(["packages", "all"]);

  updateSeoMeta({
    title: `باقات الاشتراك في تطبيق ${appName} | ${Store.labels.siteName}`,
    description: `اشترك مباشرة من موقع ${Store.labels.siteName} واستمتع بقراءة كل الكتب في تطبيق ${appName} بلا حدود.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg"
  });

  // رسم هيكل الصفحة مرة واحدة مع فصل قائمة الطلبات الحية لمنع أي وميض أو قفزة تمرير
  container.innerHTML = `
    <!-- الترويسة المؤسسية لعضوية القراءة الرقمية -->
    <section class="glass-card section-card ${vip ? "vip-shimmer-card" : ""}">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;">
        <div style="flex:1;min-width:240px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <span class="badge ${vip ? "badge-vip" : "badge-brand"}">
              <i data-lucide="crown" class="icon-pulse"></i>
              <span>${vip ? "عضويتك المميزة نشطة" : `عضوية تطبيق «${escapeHtml(appName)}» الرقمية`}</span>
            </span>
            ${vip && remainingDays !== null ? `
              <span class="badge ${remainingDays <= 7 ? "badge-danger" : "badge-success"} tabular-nums">
                <i data-lucide="clock"></i>
                <span>متبقٍ ${remainingDays} يوم${remainingDays <= 7 ? " — اشتراكك يقترب من الانتهاء" : ""}</span>
              </span>
            ` : ""}
          </div>

          <h1 style="font-size:clamp(1.36rem,2.7vw,1.78rem);line-height:1.34;">
            ${vip
              ? "مدّد اشتراكك أو رقّي باقتك بكل سلاسة"
              : `افتح مكتبة «${escapeHtml(Store.labels.siteName)}» الكاملة في تطبيق «${escapeHtml(appName)}»`
            }
          </h1>

          <p class="text-muted" style="font-size:0.9rem;margin-top:6px;line-height:1.78;max-width:640px;">
            ${vip
              ? `باقتك الحالية: <strong>${escapeHtml(Store.subscription?.packageName || "مفعّلة")}</strong> — صالحة حتى <strong>${Store.subscription?.expiresAt ? formatDateArabic(Store.subscription.expiresAt) : "مفتوح"}</strong>.`
              : `اختر الباقة المناسبة لك، وبمجرد التحقق من الحوالة يُفعّل اشتراكك مباشرة على بريدك الإلكتروني وتُفتح لك كافة الإصدارات الرقمية المحمية داخل تطبيق «${escapeHtml(appName)}».`
            }
          </p>
        </div>

        ${extCenter.enabled && extCenter.url ? `
          <a href="${escapeHtml(safeUrl(extCenter.url))}" target="_blank" rel="noopener" class="btn btn-dark">
            ${extCenter.iconUrl
              ? `<img src="${escapeHtml(safeUrl(extCenter.iconUrl))}" style="width:20px;height:20px;border-radius:5px;object-fit:contain;" alt="" />`
              : `<i data-lucide="external-link"></i>`
            }
            <span>الشراء عبر ${escapeHtml(extCenter.name || "مركز الاشتراكات")}</span>
          </a>
        ` : ""}
      </div>

      <!-- مسار التفعيل السريع في 3 خطوات واضحة -->
      <div class="detail-meta-grid" style="margin-top:16px;">
        <div class="detail-meta-item">
          <i data-lucide="layers"></i>
          <div>
            <small>1. اختر باقتك</small>
            <strong>باقات مرنة بخصومات واضحة</strong>
          </div>
        </div>
        <div class="detail-meta-item">
          <i data-lucide="landmark"></i>
          <div>
            <small>2. حوّل وارفع الإيصال</small>
            <strong>نسخ سريع للحساب ومعاينة فورية</strong>
          </div>
        </div>
        <div class="detail-meta-item">
          <i data-lucide="shield-check"></i>
          <div>
            <small>3. تفعيل موثّق وفاتورة PDF</small>
            <strong>يُفتح تلقائياً على بريدك في تطبيق «${escapeHtml(appName)}»</strong>
          </div>
        </div>
      </div>
    </section>

    <!-- تنبيه الخصم التلقائي النشط للباقات -->
    ${autoPkgCoupon ? `
      <div class="glass-card section-card" style="padding:14px 18px;border-color:rgba(21,128,61,0.32);background:var(--success-soft);color:var(--success);display:flex;align-items:center;gap:10px;">
        <i data-lucide="sparkles" class="icon-sparkle" style="width:20px;height:20px;flex-shrink:0;"></i>
        <strong style="font-size:0.9rem;">
          ${escapeHtml(autoPkgCoupon.autoMessage || `عرض متاح الآن: خصم تلقائي بقيمة ${autoPkgCoupon.type === "percent" ? `${autoPkgCoupon.value}%` : formatCurrency(autoPkgCoupon.value, currency)} يُطبّق تلقائياً عند اختيار باقتك.`)}
        </strong>
      </div>
    ` : ""}

    <!-- شبكة الباقات الاحترافية -->
    ${!salesOpen ? `
      <div class="glass-card empty-state">
        <i data-lucide="pause-circle"></i>
        <p>الاشتراك المباشر عبر الموقع متوقف مؤقتاً حالياً.</p>
      </div>
    ` : Store.packages.length === 0 ? `
      <div class="glass-card empty-state">
        <i data-lucide="crown"></i>
        <p>لا توجد باقات اشتراك متاحة حالياً، راجعنا قريباً.</p>
      </div>
    ` : `
      <section>
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="crown" class="icon-pulse"></i>
            <span>باقات الاشتراك المتاحة</span>
          </h2>
          <span class="badge badge-brand tabular-nums">
            <i data-lucide="layers"></i>
            <span>${Store.packages.length} باقات</span>
          </span>
        </div>

        <div class="sub-plans-row" role="radiogroup" aria-label="اختر باقة الاشتراك">
          ${[...Store.packages].sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0)).map((pkg) => {
            const price = Number(pkg.price || 0);
            const oldPrice = Number(pkg.oldPrice || 0);
            const hasDisc = oldPrice > price && oldPrice > 0;
            const saveAmount = hasDisc ? oldPrice - price : 0;
            const pct = hasDisc ? Math.round((saveAmount / oldPrice) * 100) : 0;
            const durationDays = Number(pkg.durationDays || 30);
            const dailyCost = durationDays > 0 && price > 0 ? (price / durationDays).toFixed(2) : null;

            return `
              <article class="glass-card plan-card sub-plan-card ${pkg.isPopular ? "is-popular is-selected" : ""}" data-plan-card="${escapeHtml(pkg.id)}" role="radio" tabindex="0" aria-checked="${pkg.isPopular ? "true" : "false"}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                  <div style="min-width:0;">
                    <h3 style="font-size:1.18rem;display:flex;align-items:center;gap:7px;">
                      <span class="sub-plan-radio" aria-hidden="true"></span><i data-lucide="crown" style="width:18px;height:18px;color:${pkg.isPopular ? "var(--brand-500)" : "var(--vip-gold)"};flex-shrink:0;"></i>
                      <span>${escapeHtml(pkg.name)}</span>
                    </h3>
                    ${pkg.description ? `<p class="text-muted" style="font-size:0.85rem;line-height:1.6;margin-top:4px;">${escapeHtml(pkg.description)}</p>` : ""}
                    ${pkg.promoTagline ? `
                      <p class="text-brand" style="font-size:0.83rem;font-weight:600;margin-top:4px;line-height:1.5;">
                        ${escapeHtml(pkg.promoTagline)}
                      </p>
                    ` : ""}
                  </div>

                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0;">
                    ${pkg.isPopular ? `
                      <span class="badge badge-brand">
                        <i data-lucide="flame"></i>
                        <span>الأكثر اختياراً</span>
                      </span>
                    ` : ""}
                    ${hasDisc ? `
                      <span class="discount-ribbon-anim">
                        <i data-lucide="percent" style="width:11px;height:11px;"></i>
                        <span>وفر ${pct}%</span>
                      </span>
                    ` : ""}
                  </div>
                </div>

                <div class="plan-price-row sub-plan-price">
                  <span class="tabular-nums" >
                    ${formatCurrency(price, currency)}
                  </span>
                  ${hasDisc ? `<span class="price-old" style="font-size:0.95rem;">${formatCurrency(oldPrice, currency)}</span>` : ""}
                  <span class="text-muted tabular-nums" style="font-size:0.84rem;">
                    / ${durationDays} يوم
                  </span>
                  ${dailyCost ? `
                    <span class="badge badge-neutral tabular-nums" style="margin-right:auto;font-size:0.72rem;">
                      ≈ ${dailyCost} ${escapeHtml(currency)} / يوم
                    </span>
                  ` : ""}
                </div>

                ${hasDisc ? `
                  <div style="display:flex;align-items:center;gap:6px;font-size:0.8rem;color:var(--success);font-weight:700;">
                    <i data-lucide="badge-percent" style="width:15px;height:15px;"></i>
                    <span>توفر ${formatCurrency(saveAmount, currency)} مقارنة بالسعر الأساسي</span>
                  </div>
                ` : ""}

                <hr class="sub-plan-divider" /><div class="plan-feature-list sub-plan-features">
                  <div class="plan-feature-item sub-plan-feature">
                    <i data-lucide="check"></i>
                    <span>صلاحية كاملة لمدة <strong class="tabular-nums">${durationDays} يوماً</strong></span>
                  </div>
                  <div class="plan-feature-item sub-plan-feature">
                    <i data-lucide="check"></i>
                    <span>دخول متزامن على حتى <strong class="tabular-nums">${pkg.maxDevices || 5} أجهزة</strong></span>
                  </div>
                  <div class="plan-feature-item sub-plan-feature"><i data-lucide="check"></i><span>حتى <strong class="tabular-nums">${Number(pkg.maxProfiles) || 5} ملفات عائلية</strong></span></div>
                  ${Number(pkg.trialDays) > 0 ? `<div class="plan-feature-item sub-plan-feature"><i data-lucide="check"></i><span>تجربة مجانية <strong>${pkg.trialDays} يوماً</strong> للمشترك الجديد</span></div>` : ""}
                  ${Number(pkg.maxDownloads) > 0 ? `<div class="plan-feature-item sub-plan-feature"><i data-lucide="check"></i><span>تنزيل دون اتصال حتى <strong>${pkg.maxDownloads}</strong> كتاباً</span></div>` : ""}
                  ${Number(pkg.graceDays) > 0 ? `<div class="plan-feature-item sub-plan-feature"><i data-lucide="check"></i><span>فترة سماح <strong>${pkg.graceDays} أيام</strong> بعد الانتهاء</span></div>` : ""}
                  ${(pkg.features || []).map((ft) => `
                    <div class="plan-feature-item sub-plan-feature">
                      <i data-lucide="check"></i>
                      <span>${escapeHtml(ft)}</span>
                    </div>
                  `).join("")}
                </div>

                <div style="margin-top:auto;padding-top:12px;">
                  
                  ${Number(pkg.trialDays) > 0 && !vip ? `<button type="button" class="btn btn-ghost btn-block" data-trial-pkg="${escapeHtml(pkg.id)}" style="margin-top:8px"><i data-lucide="gift"></i><span>ابدأ التجربة المجانية</span></button>` : ""}
                  <a class="btn btn-ghost btn-block" style="margin-top:8px" href="${escapeHtml(saadOpenInAppUrl(saadPackagePath(pkg.id), Store.settings.appLinks || {}, navigator.userAgent || ""))}">
                    <i data-lucide="smartphone"></i>
                    <span>افتح الباقة في تطبيق SAAD</span>
                  </a>
                </div>
              </article>
            `;
          }).join("")}
        </div>
        <button type="button" class="sub-plan-cta" id="sub-plan-cta" data-choose-pkg="">اشترك الآن</button>
      </section>
    `}

    <!-- منطقة متابعة طلبات اشتراك العميل لحظياً بدون إعادة رسم الصفحة -->
    <div id="sub-orders-live-zone"></div>
  `;


  const planCards=[...container.querySelectorAll("[data-plan-card]")];
  const planCta=container.querySelector("#sub-plan-cta");
  const selectPlan=(card)=>{planCards.forEach(c=>{const on=c===card;c.classList.toggle("is-selected",on);c.setAttribute("aria-checked",on?"true":"false");});if(planCta&&card)planCta.setAttribute("data-choose-pkg",card.getAttribute("data-plan-card"));};
  planCards.forEach(card=>{card.addEventListener("click",(e)=>{if(e.target.closest("button,a"))return;selectPlan(card);});card.addEventListener("keydown",(e)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selectPlan(card);}});});
  selectPlan(planCards.find(c=>c.classList.contains("is-selected"))||planCards[0]);
  container.querySelectorAll("[data-trial-pkg]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!Store.user) return ctx.promptLogin("سجّل دخولك لبدء التجربة المجانية.");
      const pkg = Store.packages.find((p) => p.id === btn.getAttribute("data-trial-pkg"));
      if (!pkg) return;
      const ok = await confirmAction({
        title: "بدء التجربة المجانية",
        message: `هل أنت متأكد من إرسال طلب تجربة مجانية لباقة «${pkg.title || pkg.name || "الاشتراك"}»؟`,
        confirmText: "نعم، إرسال الطلب",
        cancelText: "تراجع"
      });
      if (!ok) return;
      runButtonAction(btn, async () => {
        try {
          await createTrialViaBridge(pkg.id);
          showToast("وصل طلب تجربتك المجانية، تُفعّل بعد مراجعة سريعة من الدار.", "success");
          return true;
        } catch (e) {
          showToast(e?.message || "تعذر إرسال طلب التجربة.", "danger");
          return false;
        }
      }, { loadingText: "جارٍ الإرسال...", doneText: "تم الإرسال" });
    });
  });
  container.querySelectorAll("[data-choose-pkg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!Store.user) {
        return ctx.promptLogin("سجّل دخولك الأول بجوجل عشان نربط اشتراكك بحسابك وتقدر تتابع تفعيله.");
      }
      if (Store.user.emailVerified === false) {
        return showToast("وثّق بريدك الإلكتروني أولاً لإتمام الاشتراك، ثم حاول مجدداً.", "warning");
      }
      const pkg = Store.packages.find((p) => p.id === btn.getAttribute("data-choose-pkg"));
      if (pkg) openSubscribeFlowModal(pkg, autoPkgCoupon);
    });
  });

  const paintSubOrdersZone = () => {
    const zone = container.querySelector("#sub-orders-live-zone");
    if (!zone) return;

    if (!Store.user || mySubOrders.length === 0) {
      zone.innerHTML = "";
      return;
    }

    zone.innerHTML = `
      <section class="glass-card section-card">
        <div class="section-header">
          <h2 class="section-title">
            <i data-lucide="history"></i>
            <span>متابعة طلبات اشتراكك (${mySubOrders.length})</span>
          </h2>
          <span class="badge badge-brand">
            <i data-lucide="radio" class="icon-pulse"></i>
            <span>تحديث لحظي</span>
          </span>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px;">
          ${mySubOrders.map((ord) => {
            const currency = orderCurrencySymbol(ord, Store.settings.currency || "ج.م");
            const st = SUB_ORDER_META[ord.status] || {
              label: ord.status || "قيد المراجعة",
              cls: "badge-neutral",
              icon: "clock",
              stepIdx: 0
            };
            const code = invoiceNumberOf(ord, ord.id);
            const waUrl = buildSubWhatsAppUrl(ord);

            return `
              <article style="padding:16px;border-radius:var(--r-card-sm,16px);background:var(--bg-paper-alt);border:1px solid var(--card-border);display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <i data-lucide="receipt" style="width:17px;height:17px;color:var(--brand-500);"></i>
                    <strong class="ltr-text" style="font-size:1rem;">${escapeHtml(code)}</strong>
                    <button
                      type="button"
                      class="icon-only-btn"
                      style="width:28px;height:28px;"
                      data-copy-sub-txt="${escapeHtml(code)}"
                      aria-label="نسخ رقم التذكرة"
                      title="نسخ رقم التذكرة"
                    >
                      <i data-lucide="copy" style="width:13px;height:13px;"></i>
                    </button>
                    <span class="text-muted" style="font-size:0.78rem;display:inline-flex;align-items:center;gap:4px;">
                      <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                      <span>${formatDateArabic(ord.createdAt)}</span>
                    </span>
                  </div>
                  <span class="badge ${st.cls}">
                    <i data-lucide="${st.icon}"></i>
                    <span>${st.label}</span>
                  </span>
                </div>

                <!-- مسار حالة الاشتراك المتصل في 3 خطوات -->
                ${st.stepIdx >= 0 ? `
                  <div class="order-stepper" style="grid-template-columns:repeat(3,1fr);">
                    ${SUB_STEPS.map((step, i) => `
                      <div class="order-step ${i < st.stepIdx ? "done" : i === st.stepIdx ? "current" : ""}">
                        <div class="order-step-dot"><i data-lucide="${step.icon}"></i></div>
                        <span>${step.label}</span>
                      </div>
                    `).join("")}
                  </div>
                ` : ""}

                <!-- تفاصيل كاملة ومنظمة لطلب الاشتراك -->
                <div class="detail-meta-grid">
                  <div class="detail-meta-item">
                    <i data-lucide="crown"></i>
                    <div>
                      <small>الباقة والمدة</small>
                      <strong>${escapeHtml(ord.packageName || "—")} (${ord.durationDays || 30} يوم • ${ord.maxDevices || 5} أجهزة)</strong>
                    </div>
                  </div>

                  <div class="detail-meta-item">
                    <i data-lucide="mail"></i>
                    <div>
                      <small>البريد المستفيد من التفعيل</small>
                      <strong class="ltr-text">${escapeHtml(ord.targetEmail || "—")}</strong>
                    </div>
                  </div>

                  <div class="detail-meta-item">
                    <i data-lucide="landmark"></i>
                    <div>
                      <small>وسيلة التحويل</small>
                      <strong>${escapeHtml(ord.paymentMethodName || "تحويل مباشر")}</strong>
                    </div>
                  </div>

                  <div class="detail-meta-item">
                    <i data-lucide="wallet"></i>
                    <div>
                      <small>المبلغ النهائي</small>
                      <strong class="text-brand tabular-nums">
                        ${formatCurrency(ord.total || 0, currency)}
                        ${Number(ord.discount || 0) > 0 ? `<span class="text-success" style="font-size:0.76rem;"> (خصم ${formatCurrency(ord.discount, currency)})</span>` : ""}
                      </strong>
                    </div>
                  </div>
                </div>

                ${ord.adminNote ? `
                  <div class="ticket-reply-box">
                    <strong style="display:inline-flex;align-items:center;gap:6px;">
                      <i data-lucide="message-square-reply" style="width:15px;height:15px;"></i>
                      <span>ملاحظة الإدارة:</span>
                    </strong>
                    <p style="margin-top:3px;line-height:1.7;">${escapeHtml(ord.adminNote)}</p>
                  </div>
                ` : ""}

                <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--glass-border);">
                  ${ord.receiptUrl ? `
                    <a href="${escapeHtml(safeUrl(ord.receiptUrl))}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
                      <i data-lucide="image"></i>
                      <span>عرض الإيصال</span>
                    </a>
                  ` : ""}
                  ${ord.status === "pending_payment" && feature("payments.online") ? `
                    <button type="button" class="btn btn-success btn-sm" data-pay-sub-online="${escapeHtml(ord.id)}">
                      <i data-lucide="credit-card"></i>
                      <span>إكمال الدفع الإلكتروني</span>
                    </button>
                  ` : ""}
                  ${(ord.status === "pending_verification" || ord.status === "pending_whatsapp") && waUrl ? `
                    <a href="${escapeHtml(safeUrl(waUrl))}" target="_blank" rel="noopener" class="btn btn-success btn-sm">
                      <i data-lucide="message-circle"></i>
                      <span>تأكيد ومتابعة عبر واتساب</span>
                    </a>
                  ` : ""}
                  <button type="button" class="btn btn-primary btn-sm" data-pdf-subord="${escapeHtml(ord.id)}">
                    <i data-lucide="printer"></i>
                    <span>فاتورة PDF</span>
                  </button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      </section>
    `;

    zone.querySelectorAll("[data-copy-sub-txt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const val = btn.getAttribute("data-copy-sub-txt");
        try {
          if (!navigator.clipboard?.writeText) throw new Error("unavailable");
          await navigator.clipboard.writeText(val);
          triggerActionBurst(btn, "#16A34A");
          showToast("تم نسخ رقم تذكرة الاشتراك.", "success", 2200);
        } catch (_) {
          showToast("تعذر النسخ التلقائي. انسخ رقم التذكرة يدوياً.", "warning", 3000);
        }
      });
    });

    zone.querySelectorAll("[data-pay-sub-online]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!Store.user || Store.user.emailVerified === false || !feature("payments.online")) {
          return showToast("الدفع الإلكتروني بحساب وبريد موثّق فقط.", "warning");
        }
        const subId = btn.getAttribute("data-pay-sub-online");
        const ord = mySubOrders.find((o) => o.id === subId);
        const ok = await confirmAction({
          title: "تأكيد الدفع الإلكتروني",
          message: ord?.ticketCode
            ? `هل أنت متأكد من المتابعة للدفع الإلكتروني لتذكرة الاشتراك ${ord.ticketCode}؟`
            : "هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني للاشتراك؟",
          confirmText: "نعم، متابعة للدفع",
          cancelText: "تراجع"
        });
        if (!ok) return;
        runButtonAction(
          btn,
          async () => {
            try {
              const session = await createOnlinePaymentSession("subscription_order", subId);
              window.location.assign(session.approvalUrl);
              return true;
            } catch (err) {
              showToast(err?.message || "تعذر بدء الدفع الإلكتروني حالياً.", "danger");
              return false;
            }
          },
          { loadingText: "جاري التحويل للدفع...", doneText: "تم", restoreAfter: false }
        );
      });
    });

    zone.querySelectorAll("[data-pdf-subord]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ord = mySubOrders.find((o) => o.id === btn.getAttribute("data-pdf-subord"));
        if (!ord) return;
        runButtonAction(
          btn,
          async () => {
            printInvoiceDocument(buildSubscriptionPdfHtml(ord));
            return true;
          },
          { loadingText: "جاري التجهيز...", doneText: "تم التجهيز", doneDuration: 700, burst: false }
        );
      });
    });

    refreshIcons(zone);
  };

  paintSubOrdersZone();
  refreshIcons(container);

  if (Store.user) {
    const q = query(collection(db, "subscription_orders"), where("userId", "==", Store.user.uid));
    unsubMySubOrders = onSnapshot(
      q,
      (snap) => {
        if (!container.isConnected || ctx.isStale?.()) return;
        mySubOrders = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        paintSubOrdersZone();
      },
      () => {}
    );
  }
}

/**
 * نافذة إتمام الاشتراك: البريد المستفيد + الكوبون (مع التحقق الكامل والإزالة) + طرق التحويل + معاينة الإيصال + التأكيد
 */
function openSubscribeFlowModal(pkg, autoCoupon) {
  // الاشتراكات والشراء بحساب وبريد موثّق دائماً، لا شراء كضيف أبداً
  if (!Store.user || Store.user.emailVerified === false) return;
  const currency = Store.settings.currency || "ج.م";
  const onlineOn = feature("payments.online");
  const myEmail = (Store.user?.email || "").toLowerCase();
  const draftKey = `sub_flow_${pkg.id}`;

  let manualCoupon = null;
  let selectedBankId = Store.paymentMethods[0]?.id || "";
  let receiptUrl = "";
  let receiptKey = "";
  let localPreviewObjectUrl = null;
  let isUploadingReceipt = false;

  const getEffectiveCoupon = () => manualCoupon || autoCoupon || null;

  const computeTotals = (couponOverride = undefined) => {
    const cp = couponOverride !== undefined ? couponOverride : getEffectiveCoupon();
    const base = Number(pkg.price || 0);
    const calc = calculateCouponTotals(cp, [{ id: pkg.id, unitPrice: base, qty: 1 }], 0, Store.settings.currencyCode);
    return {
      base, discount: calc.discount, shipping: 0, total: calc.total,
      coupon: calc.discount > 0 ? cp : null,
      minNotMet: Boolean(calc.minNotMet)
    };
  };

  const cleanupPreviewUrl = () => {
    if (localPreviewObjectUrl) {
      URL.revokeObjectURL(localPreviewObjectUrl);
      localPreviewObjectUrl = null;
    }
  };

  const renderBankDetailsHtml = (bank) => {
    if (!bank) {
      return `<p class="text-muted">بيانات التحويل غير متاحة حالياً؛ تواصل معنا عبر واتساب الدار أو راسلنا على info@safaqatkitabiya.com وسنرسلها إليك.</p>`;
    }
    return `
      <div style="padding:14px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:9px;">
        <div style="display:flex;align-items:center;gap:10px;padding-bottom:8px;border-bottom:1px solid var(--glass-border);">
          ${bank.iconUrl
            ? `<img src="${escapeHtml(safeUrl(bank.iconUrl))}" style="width:40px;height:40px;border-radius:10px;object-fit:contain;background:#fff;padding:4px;border:1px solid var(--glass-border);" alt="" />`
            : `<div style="width:40px;height:40px;border-radius:10px;background:var(--brand-soft);color:var(--brand-text,#A3243A);display:flex;align-items:center;justify-content:center;"><i data-lucide="landmark"></i></div>`
          }
          <div>
            <strong style="display:block;">${escapeHtml(bank.bankName)}</strong>
            <small class="text-muted">انسخ البيانات وأتمّ التحويل من تطبيق بنكك</small>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
          <span>المستفيد: <strong>${escapeHtml(bank.accountHolder || "—")}</strong></span>
          ${bank.accountHolder ? `
            <button type="button" class="btn btn-ghost btn-sm" data-copy-val="${escapeHtml(bank.accountHolder)}">
              <i data-lucide="copy"></i><span>نسخ</span>
            </button>
          ` : ""}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
          <span>رقم الحساب: <strong class="ltr-text">${escapeHtml(bank.accountNumber || "—")}</strong></span>
          ${bank.accountNumber ? `
            <button type="button" class="btn btn-primary btn-sm" data-copy-val="${escapeHtml(bank.accountNumber)}">
              <i data-lucide="copy"></i><span>نسخ</span>
            </button>
          ` : ""}
        </div>

        ${bank.iban ? `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.86rem;">
            <span>IBAN: <strong class="ltr-text">${escapeHtml(bank.iban)}</strong></span>
            <button type="button" class="btn btn-primary btn-sm" data-copy-val="${escapeHtml(bank.iban)}">
              <i data-lucide="copy"></i><span>نسخ</span>
            </button>
          </div>
        ` : ""}

        ${bank.instructions ? `
          <small class="text-muted" style="display:flex;align-items:flex-start;gap:6px;padding-top:4px;border-top:1px dashed var(--glass-border);">
            <i data-lucide="info" style="width:14px;height:14px;color:var(--brand-500);flex-shrink:0;margin-top:2px;"></i>
            <span>${escapeHtml(bank.instructions)}</span>
          </small>
        ` : ""}
      </div>
    `;
  };

  openModal({
    title: `الاشتراك في ${pkg.name}`,
    icon: "crown",
    size: "lg",
    bodyHtml: `
      <div id="sub-flow-root" class="form-grid">
        <!-- اختيار البريد المستفيد -->
        <div class="form-group full-span" style="padding:13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);">
          <label class="form-label">
            <i data-lucide="mail"></i>
            <span>الحساب المستفيد من تفعيل الاشتراك</span>
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <label class="pill-btn active" id="lbl-em-mine" style="cursor:pointer;">
              <input type="radio" name="sub-em-mode" value="mine" checked style="display:none;" />
              <i data-lucide="user-check"></i>
              <span>بريدي الحالي (${escapeHtml(myEmail)})</span>
            </label>
            <label class="pill-btn" id="lbl-em-other" style="cursor:pointer;">
              <input type="radio" name="sub-em-mode" value="other" style="display:none;" />
              <i data-lucide="gift"></i>
              <span>بريد آخر (هدية أو حساب ثانٍ)</span>
            </label>
          </div>
          <input type="email" id="sub-other-email" class="form-control ltr-text hidden" style="margin-top:8px;" placeholder="example@gmail.com" />
        </div>

        <div class="form-group">
          <label class="form-label" for="sub-cust-name">
            <i data-lucide="user-round"></i>
            <span>اسمك الكامل *</span>
          </label>
          <input type="text" id="sub-cust-name" class="form-control" value="${escapeHtml(Store.user?.displayName || "")}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="sub-cust-phone">
            <i data-lucide="phone"></i>
            <span>رقم جوالك / واتساب *</span>
          </label>
          <input type="tel" id="sub-cust-phone" class="form-control ltr-text" placeholder="9665XXXXXXXX" />
        </div>

        <!-- كوبون خصم للباقة وملخص السعر -->
        <div class="form-group full-span">
          <label class="form-label" for="sub-cp-input">
            <i data-lucide="ticket-percent"></i>
            <span>كوبون خصم (اختياري)</span>
          </label>
          <div class="input-action-row">
            <input type="text" id="sub-cp-input" class="form-control ltr-text" placeholder="اكتب رمز الكوبون هنا..." />
            <button type="button" id="btn-sub-cp-apply" class="btn btn-dark">
              <i data-lucide="check"></i>
              <span>تطبيق</span>
            </button>
          </div>
          <div id="sub-price-summary" style="margin-top:9px;padding:12px 14px;border-radius:var(--r-card-sm,16px);background:var(--bg-paper-alt);border:1px solid var(--card-border);display:flex;flex-direction:column;gap:7px;"></div>
        </div>

        ${onlineOn ? `
        <div class="form-group full-span">
          <label class="form-label">
            <i data-lucide="wallet"></i>
            <span>طريقة الدفع</span>
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <label class="pill-btn active" data-pay-transfer-label style="cursor:pointer;">
              <input type="radio" name="sub-pay-mode" value="transfer" checked style="display:none;" />
              <i data-lucide="landmark"></i>
              <span>تحويل بنكي + إيصال</span>
            </label>
            ${onlinePaymentChoiceHtml({ onlineOn, inputName: "sub-pay-mode" })}
          </div>
          <small class="text-muted">الدفع الإلكتروني يتم على صفحة PayPal الآمنة بعد إصدار الفاتورة، بلا إيصال تحويل.</small>
        </div>` : ""}

        <div id="sub-transfer-zone" class="form-grid" style="grid-column:1/-1;">
        <!-- اختيار البنك أو المحفظة -->
        ${Store.paymentMethods.length > 0 ? `
          <div class="form-group full-span">
            <label class="form-label">
              <i data-lucide="landmark"></i>
              <span>اختر وسيلة التحويل البنكي المناسبة لك *</span>
            </label>
            <div class="pills-strip" id="sub-banks-pills">
              ${Store.paymentMethods.map((m) => `
                <button type="button" class="pill-btn ${m.id === selectedBankId ? "active" : ""}" data-pick-bank="${escapeHtml(m.id)}">
                  ${m.iconUrl
                    ? `<img src="${escapeHtml(safeUrl(m.iconUrl))}" style="width:18px;height:18px;border-radius:4px;object-fit:contain;" alt="" />`
                    : `<i data-lucide="landmark"></i>`
                  }
                  <span>${escapeHtml(m.bankName)}</span>
                </button>
              `).join("")}
            </div>
            <div id="sub-bank-details-box" style="margin-top:8px;">
              ${renderBankDetailsHtml(Store.paymentMethods.find((m) => m.id === selectedBankId))}
            </div>
          </div>
        ` : ""}

        <!-- رفع صورة إيصال التحويل مع معاينة فورية -->
        <div class="form-group full-span">
          <label class="form-label" for="sub-receipt-file">
            <i data-lucide="image-plus"></i>
            <span>صورة إيصال التحويل ${Store.paymentMethods.length > 0 ? "*" : "(اختياري)"}</span>
          </label>
          <input type="file" id="sub-receipt-file" accept="image/*" class="form-control" />
          <small id="sub-receipt-status" class="text-muted">بياناتك تُحفظ مؤقتاً تلقائياً لكي لا تفقدها عند الانتقال لتطبيق البنك.</small>
          <div id="sub-receipt-preview-box" class="hidden"></div>
        </div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-ghost" id="btn-sf-cancel">
        <i data-lucide="x"></i><span>إلغاء</span>
      </button>
      <button type="button" class="btn btn-primary" id="btn-sf-submit">
        <i data-lucide="check-circle"></i><span>إصدار فاتورة الاشتراك</span>
      </button>
    `
  });

  const flowRoot = document.getElementById("sub-flow-root");
  bindFormDraft(draftKey, flowRoot);

  // اختيار طريقة الدفع (فقط والمفتاح مفعّل؛ التحويل البنكي هو الافتراضي دائماً)
  const payOnlineSelected = () =>
    onlineOn && document.querySelector('input[name="sub-pay-mode"]:checked')?.value === "online";
  if (onlineOn) {
    const transferLbl = document.querySelector("[data-pay-transfer-label]");
    const onlineLbl = document.querySelector("[data-pay-online-label]");
    const paintPayChoice = () => {
      const online = payOnlineSelected();
      transferLbl?.classList.toggle("active", !online);
      onlineLbl?.classList.toggle("active", online);
      document.getElementById("sub-transfer-zone")?.classList.toggle("hidden", online);
      paintPriceSummary();
    };
    document.querySelectorAll('input[name="sub-pay-mode"]').forEach((r) =>
      r.addEventListener("change", paintPayChoice));
    // paintPriceSummary تُعرَّف أسفل؛ يُستدعى التبديل الأول بعد تعريفها
    queueMicrotask(paintPayChoice);
  }

  // تحديث ملخص السعر والخصم لحظياً
  const paintPriceSummary = () => {
    const box = document.getElementById("sub-price-summary");
    if (!box) return;
    const t = computeTotals();
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem;">
        <span class="text-muted">سعر الباقة (${pkg.durationDays || 30} يوماً • ${pkg.maxDevices || 5} أجهزة)</span>
        <strong class="tabular-nums">${formatCurrency(t.base, currency)}</strong>
      </div>
      ${t.discount > 0 ? `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem;color:var(--success);">
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <i data-lucide="sparkles" style="width:14px;height:14px;"></i>
            <span>التوفير (${escapeHtml(t.coupon?.code || "خصم تلقائي")})</span>
            ${manualCoupon ? `<button type="button" class="link-btn" id="btn-sub-cp-remove" style="color:var(--danger);font-size:0.78rem;">إزالة</button>` : ""}
          </span>
          <strong class="tabular-nums">- ${formatCurrency(t.discount, currency)}</strong>
        </div>
      ` : ""}
      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:7px;border-top:1px solid var(--glass-border);font-size:1.08rem;">
        <strong>${payOnlineSelected() ? "المبلغ المطلوب دفعه إلكترونياً" : "المبلغ المطلوب تحويله"}</strong>
        <strong class="text-brand tabular-nums">${formatCurrency(t.total, currency)}</strong>
      </div>
    `;
    box.querySelector("#btn-sub-cp-remove")?.addEventListener("click", () => {
      manualCoupon = null;
      const inp = document.getElementById("sub-cp-input");
      if (inp) inp.value = "";
      paintPriceSummary();
      showToast("تمت إزالة الكوبون.", "info", 2200);
    });
    refreshIcons(box);
  };
  paintPriceSummary();

  const bindCopyBtns = (scopeEl) => {
    scopeEl.querySelectorAll("[data-copy-val]").forEach((b) => {
      b.addEventListener("click", async () => {
        const val = b.getAttribute("data-copy-val");
        try {
          if (!navigator.clipboard?.writeText) throw new Error("unavailable");
          await navigator.clipboard.writeText(val);
          triggerActionBurst(b, "#16A34A");
          showToast("تم نسخ البيانات! يمكنك لصقها في تطبيق البنك.", "success", 2400);
        } catch (_) {
          showToast("تعذر النسخ التلقائي. انسخ البيانات يدوياً.", "warning", 3000);
        }
      });
    });
  };
  bindCopyBtns(flowRoot);

  // تبديل البريد الحالي أو بريد آخر (مع اكتشاف ذكي للمسودة المحفوظة)
  const lblMine = document.getElementById("lbl-em-mine");
  const lblOther = document.getElementById("lbl-em-other");
  const otherInp = document.getElementById("sub-other-email");

  const setEmailMode = (mode) => {
    const isOther = mode === "other";
    lblOther.classList.toggle("active", isOther);
    lblMine.classList.toggle("active", !isOther);
    otherInp.classList.toggle("hidden", !isOther);
    if (isOther) otherInp.focus();
  };

  lblMine.onclick = () => setEmailMode("mine");
  lblOther.onclick = () => setEmailMode("other");
  if (otherInp.value.trim() && otherInp.value.trim().toLowerCase() !== myEmail) {
    setEmailMode("other");
  }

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

  // تطبيق كوبون للباقة مع تحقق كامل من الصلاحية والحد الأدنى وعدد الاستخدامات
  const applyCpBtn = document.getElementById("btn-sub-cp-apply");
  const cpInput = document.getElementById("sub-cp-input");

  const applyCouponAction = () =>
    runButtonAction(
      applyCpBtn,
      async () => {
        const code = cpInput.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
        if (!code) {
          showToast("اكتب رمز الكوبون الأول.", "warning");
          return false;
        }
        const cp = await previewCouponViaBridge(code).catch(() => null);
        if (!cp) {
          showToast("رمز الكوبون غير صحيح.", "danger");
          return false;
        }
        const windowError = couponWindowError(cp, Date.now(), Store.settings.currencyCode);
        if (windowError) {
          showToast(windowError, "danger");
          return false;
        }
        if (cp.scope !== "packages" && cp.scope !== "all") {
          showToast("هذا الكوبون مخصص للكتب وليس لباقات الاشتراك.", "warning");
          return false;
        }
        const test = computeTotals(cp);
        if (test.minNotMet) {
          showToast(`الحد الأدنى لتفعيل هذا الكوبون ${formatCurrency(cp.minOrder, currency)}.`, "warning");
          return false;
        }

        manualCoupon = cp;
        paintPriceSummary();
        showToast(`تم تطبيق كوبون ${cp.code} بنجاح.`, "success");
        return true;
      },
      { loadingText: "جاري التحقق...", doneText: "تم التطبيق", burst: true }
    );

  applyCpBtn.onclick = applyCouponAction;
  cpInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyCouponAction();
    }
  });

  // رفع الإيصال مع التحقق من النوع والحجم ومعاينة فورية
  const fileInput = document.getElementById("sub-receipt-file");
  const receiptStatus = document.getElementById("sub-receipt-status");
  const previewBox = document.getElementById("sub-receipt-preview-box");

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      fileInput.value = "";
      return showToast("يرجى اختيار ملف صورة صالح لإيصال التحويل.", "warning");
    }
    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      fileInput.value = "";
      return showToast("حجم الصورة كبير جداً، يرجى اختيار صورة أقل من 8 ميجابايت.", "warning");
    }

    cleanupPreviewUrl();
    localPreviewObjectUrl = URL.createObjectURL(file);
    isUploadingReceipt = true;

    receiptStatus.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;color:var(--brand-text,#A3243A);font-weight:600;"><span class="btn-spinner"></span><span>جاري رفع صورة الإيصال بأمان...</span></span>`;
    previewBox.classList.remove("hidden");
    previewBox.innerHTML = `
      <div class="receipt-thumb-preview" style="background:var(--bg-paper);border-color:var(--brand-border);">
        <img src="${localPreviewObjectUrl}" alt="جاري رفع الإيصال" style="opacity:0.75;" />
        <div style="flex:1;min-width:0;">
          <strong style="display:block;font-size:0.84rem;">جاري رفع الإيصال...</strong>
          <small class="text-muted">${escapeHtml(file.name)}</small>
        </div>
      </div>
    `;

    try {
      const res = await uploadTransferReceipt(file);
      receiptUrl = res.url;
      receiptKey = res.key;
      cleanupPreviewUrl();

      receiptStatus.innerHTML = `<span style="color:var(--success);font-weight:700;">تم رفع الإيصال بنجاح، يمكنك إتمام الإصدار الآن.</span>`;
      previewBox.innerHTML = `
        <div class="receipt-thumb-preview">
          <img src="${escapeHtml(safeUrl(receiptUrl))}" alt="معاينة الإيصال" />
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:0.84rem;color:var(--success);">صورة الإيصال مرفوعة وجاهزة</strong>
            <small class="text-muted">يمكنك استبدالها أو معاينتها قبل الإرسال.</small>
          </div>
          <a href="${escapeHtml(safeUrl(receiptUrl))}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
            <i data-lucide="eye"></i><span>معاينة</span>
          </a>
        </div>
      `;
      refreshIcons(previewBox);
      triggerActionBurst(previewBox, "#16A34A");
    } catch (err) {
      cleanupPreviewUrl();
      receiptUrl = "";
      receiptKey = "";
      previewBox.classList.add("hidden");
      previewBox.innerHTML = "";
      receiptStatus.textContent = err.message;
      showToast(err.message, "danger");
    } finally {
      isUploadingReceipt = false;
    }
  });

  document.getElementById("btn-sf-cancel").onclick = () => {
    cleanupPreviewUrl();
    closeModal();
  };

  const submitBtn = document.getElementById("btn-sf-submit");
  submitBtn.onclick = async () => {
    if (!Store.user || Store.user.emailVerified === false) {
      return showToast("الاشتراك بحساب وبريد موثّق فقط. سجّل دخولك ووثّق بريدك ثم حاول مجدداً.", "warning");
    }
    if (isUploadingReceipt) {
      return showToast("انتظر ثانية حتى يكتمل رفع صورة الإيصال.", "warning");
    }

    const useOther = lblOther.classList.contains("active");
    const targetEmail = (useOther ? otherInp.value.trim() : myEmail).toLowerCase();
    const customerName = document.getElementById("sub-cust-name").value.trim();
    const customerPhone = document.getElementById("sub-cust-phone").value.trim();

    if (!EMAIL_REGEX.test(targetEmail)) {
      return showToast("يرجى كتابة البريد الإلكتروني المستفيد بشكل صحيح.", "warning");
    }
    if (!customerName || customerPhone.replace(/[^\d]/g, "").length < 7) {
      return showToast("يرجى كتابة اسمك ورقم الجوال بشكل صحيح للتواصل.", "warning");
    }
    const payOnline = payOnlineSelected();
    if (!payOnline && Store.paymentMethods.length > 0 && !receiptUrl) {
      return showToast("يرجى رفع صورة إيصال التحويل البنكي أولاً لإتمام الاشتراك.", "warning");
    }

    const totals = computeTotals();
    if (payOnline && !canPayOnline({ onlineOn, user: Store.user, total: totals.total })) {
      return showToast("الدفع الإلكتروني بحساب وبريد موثّق ولإجمالي موجب فقط؛ اختر التحويل البنكي أو راجع الباقة.", "warning");
    }
    const ok = await confirmAction({
      title: "تأكيد إصدار فاتورة الاشتراك",
      message: `هل أنت متأكد من طلب باقة «${pkg.name}» للحساب (${targetEmail}) بمبلغ ${formatCurrency(totals.total, currency)}${payOnline ? " والدفع إلكترونياً عبر PayPal" : ""}؟`,
      confirmText: "نعم، أصدر الفاتورة",
      icon: "crown"
    });
    if (!ok) return;

    const subscribeIdempotencyKey =
      (crypto?.randomUUID ? crypto.randomUUID() : `sub-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    runButtonAction(
      submitBtn,
      async () => {
        const bank = Store.paymentMethods.find((m) => m.id === selectedBankId);
        try {
          // إنشاء خادمي عبر الجسر: باقة وكوبون وبيانات وإيصال فقط؛ السعر
          // والمدة والخصم والإجمالي والفاتورة من الجسر وحده (شحن 0 صراحة).
          const created = await createSubscriptionOrderViaBridge({
            packageId: pkg.id,
            couponCode: totals.coupon?.code || "",
            customerName,
            customerPhone,
            targetEmail,
            paymentMode: payOnline ? "paypal" : "bank_transfer",
            paymentMethodId: payOnline ? "" : (bank?.id || ""),
            paymentMethodName: payOnline ? ONLINE_PAYMENT_LABEL : (bank?.bankName || "تحويل مباشر"),
            receiptUrl: payOnline ? "" : receiptUrl,
            receiptKey: payOnline ? "" : receiptKey,
            idempotencyKey: subscribeIdempotencyKey
          });
          const payload = {
            ticketCode: created.ticketCode,
            invoiceNumber: created.invoiceNumber || "",
            userId: Store.user.uid,
            userEmail: myEmail,
            targetEmail,
            customerName,
            customerPhone,
            packageId: pkg.id,
            packageName: pkg.name,
            durationDays: created.durationDays,
            maxDevices: Number(pkg.maxDevices || 5),
            subtotal: created.subtotal,
            discount: created.discount,
            shipping: created.shipping ?? 0,
            couponCode: created.couponCode || "",
            total: created.total,
            paymentMethodId: payOnline ? "" : (bank?.id || ""),
            paymentMethodName: payOnline ? ONLINE_PAYMENT_LABEL : (bank?.bankName || "تحويل مباشر"),
            ...(payOnline ? { paymentMode: "paypal_online", paymentProvider: "paypal", paymentStatus: "unpaid" } : {}),
            receiptUrl: payOnline ? "" : receiptUrl,
            receiptKey: payOnline ? "" : receiptKey,
            status: payOnline ? "pending_payment" : (receiptUrl ? "pending_verification" : "pending_whatsapp"),
            createdAt: new Date(),
            updatedAt: new Date()
          };
          let invoiceEmailResult = null;
          if (!payOnline) {
            const { normalizeInvoiceEmailResult } = await import("../core/invoice-email.js");
            invoiceEmailResult = created.invoice
              ? normalizeInvoiceEmailResult(created.invoice, true, 200)
              : await requestInvoiceEmail("subscription", created.orderId)
                .catch(() => ({ ok: false, failed: true, deliveryStatus: "failed" }));
          }
          cleanupPreviewUrl();
          clearFormDraft(draftKey);
          if (payOnline) {
            // الجسر ينشئ طلب PayPal من إجمالي الطلب الخادمي؛ المتصفح يحوّل فقط
            try {
              const session = await createOnlinePaymentSession("subscription", created.orderId);
              window.location.assign(session.approvalUrl);
              return true;
            } catch (payErr) {
              closeModal();
              showToast(payErr?.message || "حُفظ طلب اشتراكك بانتظار الدفع؛ أكمل الدفع الإلكتروني من طلبات اشتراكك أسفل الصفحة.", "danger");
              return true;
            }
          }
          closeModal();
          openSubscriptionSuccessModal({ id: created.orderId, ...payload }, invoiceEmailResult);
          return true;
        } catch (err) {
          showToast(err?.message || "حصل خطأ أثناء حفظ الطلب.", "danger");
          return false;
        }
      },
      { loadingText: "جاري إصدار الفاتورة...", doneText: "تم الإصدار", restoreAfter: false }
    );
  };
}

function openSubscriptionSuccessModal(ord, invoiceEmailResult = null) {
  const waUrl = buildSubWhatsAppUrl(ord);
  const currency = orderCurrencySymbol(ord, Store.settings.currency || "ج.م");

  openModal({
    title: `فاتورة الاشتراك ${invoiceNumberOf(ord, ord.id)}`,
    icon: "check-circle-2",
    bodyHtml: `
      <div style="text-align:center;padding:6px 0;">
        <div style="width:56px;height:56px;border-radius:18px;background:var(--success-soft);color:var(--success);display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">
          <i data-lucide="check-circle-2" style="width:28px;height:28px;"></i>
        </div>
        <p style="font-weight:700;font-size:1.06rem;">تم تأكيد طلب اشتراكك وإصدار فاتورتك بنجاح</p>
        <p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.8;">
          ${escapeHtml(invoiceEmailOutcomeText(invoiceEmailResult, "اشتراكك", "طلبات اشتراكك"))}
        </p>
        <p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.75;">
          تُراجع الحوالة ويُفعَّل الاشتراك على الحساب (<strong class="ltr-text">${escapeHtml(ord.targetEmail)}</strong>).
        </p>
        ${waUrl ? `<p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.8;">ولتسريع مراجعة الحوالة وتفعيل اشتراكك، يسعدنا أن تؤكّد الطلب عبر واتساب الدار؛ ستجد بيانات اشتراكك وفاتورتك جاهزة في الرسالة، ويكفي أن تضغط زر الإرسال.</p>` : ""}
        <div class="tabular-nums" style="font-size:1.35rem;font-weight:800;color:var(--brand-text,#A3243A);margin:10px 0 4px;">
          ${formatCurrency(ord.total || 0, currency)}
        </div>
      </div>


      ${waUrl ? `
        <a href="${escapeHtml(safeUrl(waUrl))}" target="_blank" rel="noopener" class="btn btn-success btn-lg btn-block">
          <i data-lucide="message-circle"></i>
          <span>تأكيد الاشتراك عبر واتساب لتسريع التفعيل</span>
        </a>
      ` : ""}

      <button type="button" id="btn-sub-print-pdf" class="btn btn-ghost btn-block">
        <i data-lucide="printer"></i>
        <span>حفظ فاتورة واتفاقية الاشتراك PDF</span>
      </button>
    `
  });

  const pdfBtn = document.getElementById("btn-sub-print-pdf");
  pdfBtn?.addEventListener("click", () => {
    runButtonAction(
      pdfBtn,
      async () => {
        printInvoiceDocument(buildSubscriptionPdfHtml(ord));
        return true;
      },
      { loadingText: "جاري تجهيز الفاتورة...", doneText: "جاهزة للطباعة", doneDuration: 700, burst: false }
    );
  });
}

function buildSubscriptionPdfHtml(ord) {
  const currency = orderCurrencySymbol(ord, Store.settings.currency || "ج.م");
  const siteName = Store.labels.siteName || "دار صفقات كتابية للنشر والتوزيع";
  const appName = Store.labels.appName || "SAAD";
  const brandColor = Store.branding.primaryColor || "#C4324B";
  const brandDark = Store.branding.primaryDark || "#A3243A";
  const logoUrl = Store.branding.logoUrl || "";
  const code = invoiceNumberOf(ord, ord.id);
  const st = SUB_ORDER_META[ord.status] || { label: ord.status || "قيد المراجعة" };

  return buildOfficialPdfTemplate({
    siteName,
    docSubtitle: `وثيقة وفاتورة اشتراك رقمي — تطبيق ${appName}`,
    logoUrl,
    brandColor,
    brandDark,
    invoiceCode: code,
    issueDate: formatDateArabic(ord.createdAt),
    statusLabel: st.label,
    recipientRows: [
      { icon: "user", label: "اسم المشترك", value: ord.customerName || "—" },
      { icon: "phone", label: "رقم الجوال", value: ord.customerPhone || "—", ltr: true },
      { icon: "mail", label: "البريد المستفيد من التفعيل", value: ord.targetEmail || "—", ltr: true, accent: true }
    ],
    metaRows: [
      { icon: "creditCard", label: "وسيلة التحويل", value: ord.paymentMethodName || "تحويل مباشر" },
      { icon: "calendar", label: "تاريخ الإصدار", value: formatDateArabic(ord.createdAt) }
    ],
    tableHeaders: [
      { label: "الباقة", align: "right" },
      { label: "المدة", align: "center" },
      { label: "الأجهزة المسموحة", align: "center" },
      { label: "المبلغ", align: "left" }
    ],
    tableRows: [
      [
        { value: ord.packageName || "باقة اشتراك", bold: true, align: "right" },
        { value: `${ord.durationDays || 30} يوم`, align: "center" },
        { value: `${ord.maxDevices || 5} أجهزة`, align: "center" },
        { value: formatCurrency(ord.subtotal || ord.total || 0, currency), bold: true, align: "left" }
      ]
    ],
    subtotalText: Number(ord.discount || 0) > 0 ? formatCurrency(ord.subtotal || ord.total || 0, currency) : "",
    discountLabel: ord.couponCode ? `قيمة التوفير (${ord.couponCode})` : "قيمة التوفير",
    discountText: Number(ord.discount || 0) > 0 ? formatCurrency(ord.discount, currency) : "",
    totalText: formatCurrency(ord.total || 0, currency),
    verifyTotal: ord.total || 0,
    verifyEmail: ord.targetEmail || "",
    verifyIssuedAt: (() => { const t = ord.createdAt; const d = typeof t?.toDate === "function" ? t.toDate() : new Date(t); return Number.isNaN(d.getTime()) ? "" : d.toISOString(); })(),
    footerNote: `شروط التفعيل: يُفعّل الاشتراك فور مراجعة إيصال التحويل البنكي (${ord.paymentMethodName || "تحويل مباشر"})، ويصبح متاحاً تلقائياً عند تسجيل الدخول بنفس البريد المستفيد داخل تطبيق «${appName}».`
  });
}
