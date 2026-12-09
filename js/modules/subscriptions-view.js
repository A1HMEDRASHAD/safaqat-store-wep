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
  updateSeoMeta,
  runButtonAction,
  triggerActionBurst,
  buildOfficialPdfTemplate
} from "../core/ui.js";

const SUB_ORDER_META = {
  pending_verification: {
    label: "جاري مراجعة الإيصال والتفعيل",
    cls: "badge-warning",
    icon: "clock"
  },
  pending_whatsapp: {
    label: "بانتظار تأكيدك عبر واتساب",
    cls: "badge-info",
    icon: "message-circle"
  },
  activated: {
    label: "تم التفعيل بنجاح",
    cls: "badge-success",
    icon: "check-circle-2"
  },
  rejected: {
    label: "مرفوض — راجع الملاحظة",
    cls: "badge-danger",
    icon: "x-circle"
  }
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

  if (!Store.paymentMethodsLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:150px;"></div>
        <div class="cards-grid">
          <div class="skeleton-block" style="height:310px;"></div>
          <div class="skeleton-block" style="height:310px;"></div>
          <div class="skeleton-block" style="height:310px;"></div>
        </div>
      </div>
    `;
  }

  await ensurePaymentMethods();
  if (ctx.isStale?.()) return;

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

  // رسم هيكل الصفحة الثابت مرة واحدة، وتحديث قائمة الطلبات لحظياً في منطقتها المستقلة دون قفزة
  container.innerHTML = `
    <!-- الترويسة المؤسسية للعضوية -->
    <section class="glass-card section-card ${vip ? "vip-shimmer-card" : ""}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
        <div style="flex:1;min-width:240px;">
          <span class="badge ${vip ? "badge-vip" : "badge-brand"}" style="margin-bottom:10px;">
            <i data-lucide="crown" class="icon-pulse"></i>
            <span>${vip ? "عضويتك المميزة نشطة حالياً" : `عضوية القراءة الرقمية — تطبيق «${escapeHtml(appName)}»`}</span>
          </span>

          <h1 style="font-size:clamp(1.35rem,2.6vw,1.72rem);line-height:1.35;">
            ${vip
              ? "مدّد اشتراكك أو رقّي باقتك بكل سهولة"
              : `مكتبة كاملة في جيبك داخل تطبيق «${escapeHtml(appName)}»`
            }
          </h1>

          <p class="text-muted" style="font-size:0.9rem;margin-top:6px;line-height:1.75;max-width:620px;">
            ${vip
              ? `باقتك الحالية: <strong>${escapeHtml(Store.subscription?.packageName || "مفعّلة")}</strong> — سارية حتى <strong>${Store.subscription?.expiresAt ? formatDateArabic(Store.subscription.expiresAt) : "مفتوح"}</strong>.`
              : `اختر الباقة المناسبة لك، وبمجرد تفعيلها ستفتح لك كافة الإصدارات الرقمية المحمية تلقائياً عند تسجيل الدخول بنفس بريدك في تطبيق «${escapeHtml(appName)}».`
            }
          </p>
        </div>

        ${extCenter.enabled && extCenter.url ? `
          <a href="${escapeHtml(extCenter.url)}" target="_blank" rel="noopener" class="btn btn-dark">
            ${extCenter.iconUrl
              ? `<img src="${escapeHtml(extCenter.iconUrl)}" style="width:20px;height:20px;border-radius:5px;object-fit:contain;" alt="" />`
              : `<i data-lucide="external-link"></i>`
            }
            <span>الشراء عبر ${escapeHtml(extCenter.name || "مركز الاشتراكات")}</span>
          </a>
        ` : ""}
      </div>

      <!-- شريط مزايا العضوية المختصر بأسلوب الشركات -->
      <div class="detail-meta-grid" style="margin-top:16px;">
        <div class="detail-meta-item">
          <i data-lucide="book-open-check"></i>
          <div>
            <small>وصول غير محدود</small>
            <strong>كافة الكتب والروايات الرقمية</strong>
          </div>
        </div>
        <div class="detail-meta-item">
          <i data-lucide="smartphone"></i>
          <div>
            <small>تعدد الأجهزة</small>
            <strong>مزامنة فورية لحسابك وقراءاتك</strong>
          </div>
        </div>
        <div class="detail-meta-item">
          <i data-lucide="shield-check"></i>
          <div>
            <small>تفعيل موثّق</small>
            <strong>فاتورة رسمية ومتابعة لحظية</strong>
          </div>
        </div>
      </div>
    </section>

    <!-- تنبيه الخصم التلقائي للباقات إن وُجد -->
    ${autoPkgCoupon ? `
      <div class="glass-card section-card" style="padding:14px 18px;border-color:rgba(21,128,61,0.3);background:var(--success-soft);color:var(--success);display:flex;align-items:center;gap:10px;">
        <i data-lucide="sparkles" class="icon-sparkle" style="width:20px;height:20px;flex-shrink:0;"></i>
        <strong style="font-size:0.9rem;">${escapeHtml(autoPkgCoupon.autoMessage || `عرض خاص: خصم تلقائي ${autoPkgCoupon.type === "percent" ? `${autoPkgCoupon.value}%` : formatCurrency(autoPkgCoupon.value, currency)} يُطبّق تلقائياً عند اختيار باقتك.`)}</strong>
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
            <i data-lucide="layers"></i>
            <span>اختر الباقة المناسبة لك (${Store.packages.length})</span>
          </h2>
        </div>

        <div class="cards-grid">
          ${Store.packages.map((pkg) => {
            const hasDisc = pkg.oldPrice && Number(pkg.oldPrice) > Number(pkg.price || 0);
            const pct = hasDisc
              ? Math.round(((pkg.oldPrice - pkg.price) / pkg.oldPrice) * 100)
              : 0;
            const dailyCost =
              Number(pkg.durationDays || 0) > 0 && Number(pkg.price || 0) > 0
                ? (Number(pkg.price) / Number(pkg.durationDays)).toFixed(2)
                : null;

            return `
              <article class="glass-card plan-card ${pkg.isPopular ? "is-popular" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <h3 style="font-size:1.16rem;display:flex;align-items:center;gap:7px;">
                      <i data-lucide="crown" style="width:18px;height:18px;color:${pkg.isPopular ? "var(--brand-500)" : "var(--vip-gold)"};flex-shrink:0;"></i>
                      <span>${escapeHtml(pkg.name)}</span>
                    </h3>
                    ${pkg.promoTagline ? `
                      <p class="text-brand" style="font-size:0.83rem;font-weight:600;margin-top:4px;">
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
                        <span>خصم ${pct}%</span>
                      </span>
                    ` : ""}
                  </div>
                </div>

                <div class="plan-price-row">
                  <span class="tabular-nums" style="font-size:1.85rem;font-weight:800;color:var(--brand-600);line-height:1.1;">
                    ${formatCurrency(pkg.price || 0, currency)}
                  </span>
                  ${hasDisc ? `<span class="price-old" style="font-size:0.95rem;">${formatCurrency(pkg.oldPrice, currency)}</span>` : ""}
                  <span class="text-muted tabular-nums" style="font-size:0.84rem;">
                    / ${pkg.durationDays || 30} يوم
                  </span>
                  ${dailyCost ? `
                    <span class="badge badge-neutral tabular-nums" style="margin-right:auto;font-size:0.72rem;">
                      ≈ ${dailyCost} ${escapeHtml(currency)} / يوم
                    </span>
                  ` : ""}
                </div>

                <div class="plan-feature-list">
                  <div class="plan-feature-item">
                    <i data-lucide="calendar-days" style="color:var(--brand-500);"></i>
                    <span>مدة الاشتراك: <strong class="tabular-nums">${pkg.durationDays || 30} يوماً</strong></span>
                  </div>
                  <div class="plan-feature-item">
                    <i data-lucide="smartphone" style="color:var(--brand-500);"></i>
                    <span>تعمل على حتى <strong class="tabular-nums">${pkg.maxDevices || 5} أجهزة</strong></span>
                  </div>
                  ${(pkg.features || []).map((ft) => `
                    <div class="plan-feature-item">
                      <i data-lucide="check-circle-2" style="color:var(--success);"></i>
                      <span>${escapeHtml(ft)}</span>
                    </div>
                  `).join("")}
                </div>

                <div style="margin-top:auto;padding-top:12px;">
                  <button type="button" class="btn ${pkg.isPopular ? "btn-primary" : "btn-dark"} btn-block" data-choose-pkg="${escapeHtml(pkg.id)}">
                    <i data-lucide="crown"></i>
                    <span>${vip ? "اختيار هذه الباقة" : "اشترك في هذه الباقة"}</span>
                    <i data-lucide="arrow-left"></i>
                  </button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      </section>
    `}

    <!-- منطقة متابعة طلبات اشتراك العميل لحظياً -->
    <div id="sub-orders-live-zone"></div>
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

  const paintSubOrdersZone = () => {
    const zone = container.querySelector("#sub-orders-live-zone");
    if (!zone) return;

    if (!Store.user || mySubOrders.length === 0) {
      zone.innerHTML = "";
      return;
    }

    const salesDigits = normalizeWhatsAppNumber(Store.settings.salesWhatsapp || "");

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

        <div style="display:flex;flex-direction:column;gap:12px;">
          ${mySubOrders.map((ord) => {
            const st = SUB_ORDER_META[ord.status] || {
              label: ord.status || "قيد المراجعة",
              cls: "badge-neutral",
              icon: "clock"
            };
            const code = String(ord.ticketCode || ord.id.slice(0, 12)).replace(/^#/, "");
            const waMsg = encodeURIComponent(
              `السلام عليكم، أتابع طلب الاشتراك من ${Store.labels.siteName}\n` +
              `رقم التذكرة: ${code}\n` +
              `البريد المستفيد: ${ord.targetEmail || ""}\n` +
              `الباقة: ${ord.packageName || ""}`
            );

            return `
              <article style="padding:15px;border-radius:var(--radius-md);background:rgba(255,255,255,0.88);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <i data-lucide="receipt" style="width:17px;height:17px;color:var(--brand-500);"></i>
                    <strong class="ltr-text" style="font-size:1rem;">${escapeHtml(code)}</strong>
                    <span class="text-muted" style="font-size:0.78rem;">• ${formatDateArabic(ord.createdAt)}</span>
                  </div>
                  <span class="badge ${st.cls}">
                    <i data-lucide="${st.icon}"></i>
                    <span>${st.label}</span>
                  </span>
                </div>

                <!-- تفاصيل طلب الاشتراك كاملة ومنظمة بالأيقونات -->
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
                      <small>المبلغ المدفوع</small>
                      <strong class="text-brand tabular-nums">
                        ${formatCurrency(ord.total || 0, currency)}
                        ${Number(ord.discount || 0) > 0 ? `<span class="text-success" style="font-size:0.76rem;"> (وفرت ${formatCurrency(ord.discount, currency)})</span>` : ""}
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
                    <p style="margin-top:3px;">${escapeHtml(ord.adminNote)}</p>
                  </div>
                ` : ""}

                <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--glass-border);">
                  ${ord.receiptUrl ? `
                    <a href="${escapeHtml(ord.receiptUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
                      <i data-lucide="image"></i>
                      <span>عرض الإيصال</span>
                    </a>
                  ` : ""}
                  ${(ord.status === "pending_verification" || ord.status === "pending_whatsapp") && salesDigits ? `
                    <a href="https://wa.me/${salesDigits}?text=${waMsg}" target="_blank" rel="noopener" class="btn btn-success btn-sm">
                      <i data-lucide="message-circle"></i>
                      <span>متابعة واتساب</span>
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

    zone.querySelectorAll("[data-pdf-subord]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ord = mySubOrders.find((o) => o.id === btn.getAttribute("data-pdf-subord"));
        if (ord) printInvoiceDocument(buildSubscriptionPdfHtml(ord));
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
 * نافذة إتمام الاشتراك: البريد المستفيد + الكوبون + طرق التحويل + معاينة الإيصال + التأكيد
 */
function openSubscribeFlowModal(pkg, autoCoupon) {
  const currency = Store.settings.currency || "ر.س";
  const myEmail = (Store.user?.email || "").toLowerCase();
  const draftKey = `sub_flow_${pkg.id}`;

  let activeCoupon = autoCoupon || null;
  let selectedBankId = Store.paymentMethods[0]?.id || "";
  let receiptUrl = "";
  let receiptKey = "";
  let isUploadingReceipt = false;

  const computeTotals = () => {
    const base = Number(pkg.price || 0);
    if (!activeCoupon) return { base, discount: 0, total: base };
    let discount =
      activeCoupon.type === "percent"
        ? (base * Number(activeCoupon.value || 0)) / 100
        : Math.min(base, Number(activeCoupon.value || 0));
    discount = Number(Math.min(base, discount).toFixed(2));
    return { base, discount, total: Math.max(0, Number((base - discount).toFixed(2))) };
  };

  const renderBankDetailsHtml = (bank) => {
    if (!bank) {
      return `<p class="text-muted">تواصل معنا عبر واتساب لمعرفة بيانات التحويل.</p>`;
    }
    return `
      <div style="padding:13px;border-radius:var(--radius-md);background:var(--bg-paper);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:9px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${bank.iconUrl
            ? `<img src="${escapeHtml(bank.iconUrl)}" style="width:38px;height:38px;border-radius:9px;object-fit:contain;background:#fff;padding:3px;border:1px solid var(--glass-border);" alt="" />`
            : `<div style="width:38px;height:38px;border-radius:10px;background:var(--brand-soft);color:var(--brand-600);display:flex;align-items:center;justify-content:center;"><i data-lucide="landmark"></i></div>`
          }
          <strong>${escapeHtml(bank.bankName)}</strong>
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
          <small class="text-muted" style="display:flex;align-items:flex-start;gap:5px;">
            <i data-lucide="info" style="width:14px;height:14px;color:var(--brand-500);flex-shrink:0;margin-top:2px;"></i>
            <span>${escapeHtml(bank.instructions)}</span>
          </small>
        ` : ""}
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
          <input type="email" id="sub-other-email" class="form-control ltr-text hidden" style="margin-top:8px;" placeholder="اكتب البريد المطلوب تفعيل الاشتراك عليه..." />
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

        <!-- كوبون خصم للباقة -->
        <div class="form-group full-span">
          <label class="form-label" for="sub-cp-input">
            <i data-lucide="ticket-percent"></i>
            <span>كوبون خصم (اختياري)</span>
          </label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="sub-cp-input" class="form-control ltr-text" placeholder="اكتب رمز الكوبون هنا..." />
            <button type="button" id="btn-sub-cp-apply" class="btn btn-dark">
              <i data-lucide="check"></i>
              <span>تطبيق</span>
            </button>
          </div>
          <div id="sub-price-summary" style="margin-top:8px;padding:11px 14px;border-radius:var(--radius-md);background:rgba(255,255,255,0.88);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span id="sub-cp-note" style="font-size:0.84rem;color:var(--success);display:inline-flex;align-items:center;gap:6px;">
              <i data-lucide="sparkles" style="width:15px;height:15px;"></i>
              <span>${activeCoupon ? escapeHtml(activeCoupon.autoMessage || `تم تطبيق خصم ${activeCoupon.code} تلقائياً.`) : `مدة الباقة ${pkg.durationDays || 30} يوماً`}</span>
            </span>
            <strong id="sub-final-price" class="text-brand tabular-nums" style="font-size:1.15rem;">المطلوب: ${formatCurrency(t.total, currency)}</strong>
          </div>
        </div>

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
                    ? `<img src="${escapeHtml(m.iconUrl)}" style="width:18px;height:18px;border-radius:4px;object-fit:contain;" alt="" />`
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

  bindFormDraft(draftKey, document.getElementById("sub-flow-root"));

  const bindCopyBtns = (scopeEl) => {
    scopeEl.querySelectorAll("[data-copy-val]").forEach((b) => {
      b.addEventListener("click", async () => {
        const val = b.getAttribute("data-copy-val");
        await navigator.clipboard?.writeText(val).catch(() => {});
        triggerActionBurst(b, "#16A34A");
        showToast("تم نسخ البيانات! يمكنك لصقها في تطبيق البنك.", "success", 2400);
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

  // تطبيق كوبون للباقة محمي ضد التكرار
  const applyCpBtn = document.getElementById("btn-sub-cp-apply");
  applyCpBtn.onclick = () =>
    runButtonAction(
      applyCpBtn,
      async () => {
        const code = document
          .getElementById("sub-cp-input")
          .value.trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "");
        if (!code) {
          showToast("اكتب رمز الكوبون الأول.", "warning");
          return false;
        }
        const snap = await getDoc(doc(db, "coupons", code)).catch(() => null);
        if (!snap?.exists()) {
          showToast("الكوبون ده مش موجود.", "danger");
          return false;
        }
        const cp = { code: snap.id, ...snap.data() };
        if (cp.active === false || (cp.expiresAt && Date.parse(cp.expiresAt) <= Date.now())) {
          showToast("الكوبون ده منتهي أو موقوف.", "danger");
          return false;
        }
        if (cp.scope !== "packages" && cp.scope !== "all") {
          showToast("الكوبون ده للكتب مش لباقات الاشتراك.", "warning");
          return false;
        }
        activeCoupon = cp;
        const nt = computeTotals();
        document.getElementById("sub-cp-note").innerHTML = `<i data-lucide="check-circle-2" style="width:15px;height:15px;"></i><span>تم تطبيق كوبون ${escapeHtml(cp.code)} (وفرت ${formatCurrency(nt.discount, currency)})</span>`;
        refreshIcons(document.getElementById("sub-cp-note"));
        document.getElementById("sub-final-price").textContent = `المطلوب: ${formatCurrency(nt.total, currency)}`;
        showToast("تم تطبيق خصم الكوبون بنجاح.", "success");
        return true;
      },
      { loadingText: "جاري التحقق...", doneText: "تم التطبيق", burst: true }
    );

  // رفع الإيصال وعرض معاينة مصغرة
  document.getElementById("sub-receipt-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const st = document.getElementById("sub-receipt-status");
    const previewBox = document.getElementById("sub-receipt-preview-box");
    isUploadingReceipt = true;
    st.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;color:var(--brand-600);font-weight:600;"><span class="btn-spinner"></span><span>جاري رفع صورة الإيصال بأمان...</span></span>`;

    try {
      const res = await uploadTransferReceipt(file);
      receiptUrl = res.url;
      receiptKey = res.key;
      st.innerHTML = `<span style="color:var(--success);font-weight:700;">تم رفع الإيصال بنجاح.</span>`;
      previewBox.classList.remove("hidden");
      previewBox.innerHTML = `
        <div class="receipt-thumb-preview">
          <img src="${escapeHtml(receiptUrl)}" alt="معاينة الإيصال" />
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:0.84rem;color:var(--success);">صورة الإيصال جاهزة للمراجعة</strong>
            <small class="text-muted">يمكنك استبدال الصورة باختيار ملف آخر أعلاه.</small>
          </div>
          <a href="${escapeHtml(receiptUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
            <i data-lucide="eye"></i><span>معاينة</span>
          </a>
        </div>
      `;
      refreshIcons(previewBox);
      triggerActionBurst(previewBox, "#16A34A");
    } catch (err) {
      st.textContent = err.message;
      showToast(err.message, "danger");
    } finally {
      isUploadingReceipt = false;
    }
  });

  document.getElementById("btn-sf-cancel").onclick = closeModal;
  const submitBtn = document.getElementById("btn-sf-submit");
  submitBtn.onclick = async () => {
    if (isUploadingReceipt) {
      return showToast("انتظر ثانية حتى يكتمل رفع صورة الإيصال.", "warning");
    }

    const useOther = lblOther.classList.contains("active");
    const targetEmail = (useOther ? otherInp.value.trim() : myEmail).toLowerCase();
    const customerName = document.getElementById("sub-cust-name").value.trim();
    const customerPhone = document.getElementById("sub-cust-phone").value.trim();

    if (!targetEmail || !targetEmail.includes("@")) {
      return showToast("اكتب البريد الإلكتروني المطلوب بشكل صحيح.", "warning");
    }
    if (!customerName || !customerPhone) {
      return showToast("اكتب اسمك ورقم الجوال للتواصل.", "warning");
    }
    if (Store.paymentMethods.length > 0 && !receiptUrl) {
      return showToast("يرجى رفع صورة إيصال التحويل البنكي أولاً لإتمام الاشتراك.", "warning");
    }

    const totals = computeTotals();
    const ok = await confirmAction({
      title: "تأكيد إصدار فاتورة الاشتراك",
      message: `هل أنت متأكد من طلب باقة «${pkg.name}» للحساب (${targetEmail}) بمبلغ ${formatCurrency(totals.total, currency)}؟`,
      confirmText: "نعم، أصدر الفاتورة",
      icon: "crown"
    });
    if (!ok) return;

    runButtonAction(
      submitBtn,
      async () => {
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
        <div style="width:54px;height:54px;border-radius:18px;background:var(--success-soft);color:var(--success);display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">
          <i data-lucide="check-circle-2" style="width:28px;height:28px;"></i>
        </div>
        <p style="font-weight:700;font-size:1.05rem;">وصلنا طلب اشتراكك والإيصال بنجاح</p>
        <p class="text-muted" style="margin-top:6px;font-size:0.9rem;line-height:1.75;">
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
        <i data-lucide="printer"></i>
        <span>احفظ فاتورة واتفاقية الاشتراك PDF</span>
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
  const brandDark = Store.branding.primaryDark || "#991B1B";
  const logoUrl = Store.branding.logoUrl || "";
  const code = String(ord.ticketCode || ord.id.slice(0, 12)).replace(/^#/, "");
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
    footerNote: `شروط التفعيل: يُفعّل الاشتراك فور مراجعة إيصال التحويل البنكي (${ord.paymentMethodName || "تحويل مباشر"})، ويصبح متاحاً تلقائياً عند تسجيل الدخول بنفس البريد المستفيد داخل تطبيق «${appName}».`
  });
}
