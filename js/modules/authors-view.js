import {
  db,
  collection,
  getDocs,
  query,
  where,
  limit
} from "../core/firebase-client.js";
import {
  Store,
  ensureAllAuthors,
  ensureAuthorById,
  toggleFollowAuthor,
  feature,
  ensureContracts,
  loadCatalogApi
} from "../core/store.js";
import { authorHref, contractHref, saadAuthorPath, saadOpenInAppUrl } from "../core/links.js";
import { authorAvatarSrc, authorBannerSrc } from "../core/author-avatar.js";
import { sanitizePublicBook, isStrictlyVerifiedAuthor } from "../core/public-book.js";
import { normalizeBookAuthors } from "../core/book-authors.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  safeUrl,
  safeCount,
  showToast,
  formatDateArabic,
  updateSeoMeta,
  verifiedBadgeHtml,
  openModal,
  closeModal,
  getSocialMeta,
  runButtonAction,
  triggerActionBurst
} from "../core/ui.js";

let authorDetailTab = "books"; // books | snippets

// عدّ إصدارات كل مؤلف من الكتالوج المحمّل من الجسر (R2) دون مسح مجموعة books كاملة في Firestore
let authorBookCounts = null;
async function ensureAuthorBookCounts() {
  if (authorBookCounts) return authorBookCounts;
  try {
    const cached = JSON.parse(sessionStorage.getItem("safaqat_author_counts_v3") || "null");
    if (cached && Date.now() - cached.at < 10 * 60 * 1000 && cached.counts) {
      authorBookCounts = cached.counts;
      return authorBookCounts;
    }
  } catch {}
  let pool = Store.books;
  if (!pool || pool.length < (Store.catalogStats?.books || 0)) {
    const apiBooks = await loadCatalogApi().catch(() => null);
    if (apiBooks?.length) pool = apiBooks;
  }
  const counts = {};
  for (const b of pool || []) {
    if (!b || b.published === false) continue;
    // كل مؤلف في المجموعة يُحسب له الكتاب، لا الرئيسي وحده
    for (const a of normalizeBookAuthors(b)) {
      if (a.id) counts[a.id] = (counts[a.id] || 0) + 1;
    }
  }
  if (Object.keys(counts).length === 0) return null; // فشل/فراغ: لا نخفي كل المؤلفين
  try { sessionStorage.setItem("safaqat_author_counts_v3", JSON.stringify({ at: Date.now(), counts })); } catch {}
  authorBookCounts = counts;
  return authorBookCounts;
}

export async function renderList(container, ctx) {
  const { navigate } = ctx;

  if (!Store.authorsLoaded) {
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:64px;"></div>
        <div class="cards-grid">
          <div class="skeleton-block" style="height:210px;"></div>
          <div class="skeleton-block" style="height:210px;"></div>
          <div class="skeleton-block" style="height:210px;"></div>
        </div>
      </div>
    `;
  }

  await ensureAllAuthors();
  await ensureAuthorBookCounts();
  if (ctx.isStale?.()) return;

  updateSeoMeta({
    title: `${Store.labels.authorsSection} | ${Store.labels.siteName}`,
    description: `تعرّف على مؤلفي وكتّاب ${Store.labels.siteName} وتابع أحدث إصداراتهم ومقتطفاتهم.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon.svg"
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="feather" class="icon-wiggle"></i>
        <span>${escapeHtml(Store.labels.authorsSection)}</span>
        <span class="badge badge-brand tabular-nums">${Store.authors.filter((a) => a.hidden !== true && a.published !== false && (!authorBookCounts || (authorBookCounts[a.id] || 0) > 0)).length}</span>
      </h1>

      <button type="button" class="pill-btn" id="btn-authors-open-search" aria-label="ابحث عن مؤلف في البحث الموحد">
        <i data-lucide="search"></i><span>ابحث عن مؤلف</span>
      </button>
    </div>

    <div id="authors-cards-grid" class="cards-grid"></div>
  `;

  const paint = (q = "") => {
    const low = q.trim().toLowerCase();
    const list = Store.authors.filter(
      (a) =>
        a.hidden !== true &&
        a.published !== false &&
        // لا يظهر مؤلف بلا إصدارات منشورة (يتيم أو كتبه غير منشورة بعد)
        (!authorBookCounts || (authorBookCounts[a.id] || 0) > 0) &&
        (!low || `${a.name || ""} ${a.bio || ""}`.toLowerCase().includes(low))
    );
    const grid = container.querySelector("#authors-cards-grid");
    if (!grid) return;

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="glass-card empty-state" style="grid-column:1/-1;">
          <i data-lucide="user-x"></i>
          <p>ملقيناش مؤلفين بالاسم ده حالياً.</p>
        </div>
      `;
      refreshIcons(grid);
      return;
    }

    grid.innerHTML = list.map((a) => {
      const booksCount = authorBookCounts?.[a.id] ?? Store.books.filter((b) => b.authorId === a.id).length;
      const verified = isStrictlyVerifiedAuthor(a);
      const isFollowing = Store.followedAuthors.has(a.id);

      return `
        <article class="glass-card" style="overflow:hidden;cursor:pointer;display:flex;flex-direction:column;" data-open-author="${escapeHtml(a.id)}">
          <div style="height:76px;position:relative;overflow:hidden;background:var(--bg-paper-alt);">
            <img src="${escapeHtml(safeUrl(authorBannerSrc(a)))}" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;" />
            ${isFollowing ? `
              <span class="badge badge-solid" style="position:absolute;top:10px;left:10px;">
                <i data-lucide="user-check"></i>
                <span>متابَع</span>
              </span>
            ` : ""}
          </div>

          <div style="padding:0 16px 16px;margin-top:-32px;position:relative;z-index:2;display:flex;flex-direction:column;gap:9px;flex:1;">
            <div style="display:flex;align-items:flex-end;gap:12px;">
              <img src="${escapeHtml(authorAvatarSrc(a))}" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:3px solid var(--sfq-surface, #fff);background:var(--sfq-surface, #fff);box-shadow:var(--shadow-sm);flex-shrink:0;" alt="${escapeHtml(a.name)}" loading="lazy" decoding="async" width="64" height="64" />
              <div style="padding-top:32px;min-width:0;flex:1;">
                <h2 style="font-size:1.05rem;display:flex;align-items:center;gap:5px;">
                  <a href="${escapeHtml(authorHref(a.id))}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.name)}</a>
                  ${verified ? verifiedBadgeHtml() : ""}
                </h2>
              </div>
            </div>

            <p class="text-muted" style="font-size:0.84rem;line-height:1.65;">
              ${escapeHtml((a.bio || "كاتب ومؤلف في دار صفقات كتابية.").slice(0, 115))}
            </p>

            <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--glass-border);">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-brand tabular-nums">
                  <i data-lucide="book-open"></i>
                  <span>${safeCount(booksCount)} إصدار</span>
                </span>
                <span class="badge badge-neutral tabular-nums">
                  <i data-lucide="users"></i>
                  <span>${safeCount(a.followersCount)} متابع</span>
                </span>
              </div>
              <i data-lucide="arrow-left" style="width:16px;height:16px;color:var(--brand-500);flex-shrink:0;"></i>
            </div>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-open-author]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(`author/${card.getAttribute("data-open-author")}`);
      });
    });
    refreshIcons(grid);
  };

  paint();
  container.querySelector("#btn-authors-open-search")?.addEventListener("click", () => navigate("search?type=author"));
  refreshIcons(container);
}

export async function renderDetail(container, ctx) {
  const { id, navigate, promptLogin, setContextualDock } = ctx;

  if (!ctx._internalTabSwitch) {
    authorDetailTab = "books";
    container.innerHTML = `
      <div class="boot-skeleton" aria-hidden="true">
        <div class="skeleton-block" style="height:260px;"></div>
        <div class="skeleton-grid">
          <div class="skeleton-block skeleton-card"></div>
          <div class="skeleton-block skeleton-card"></div>
        </div>
      </div>
    `;
  }

  const author = await ensureAuthorById(id);
  if (ctx.isStale?.()) return;

  if (!author) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="user-x"></i>
        <p>ملقيناش صفحة المؤلف ده.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-au>
          <i data-lucide="arrow-right"></i>
          <span>رجوع للمؤلفين</span>
        </button>
      </div>
    `;
    container.querySelector("[data-back-au]")?.addEventListener("click", () => navigate("authors"));
    refreshIcons(container);
    return;
  }

  const showSnippetsTab = feature("store.section.authorSnippets");
  if (!showSnippetsTab) authorDetailTab = "books";

  const authorContracts = feature("contracts.tab")
    ? (await ensureContracts().catch(() => [])).filter((c) => c.authorId === author.id).slice(0, 6)
    : [];
  const [authorBooksSnap, snipsSnap] = await Promise.all([
    getDocs(query(collection(db, "books"), where("authorId", "==", author.id), limit(60))).catch(() => ({ docs: [] })),
    showSnippetsTab
      ? getDocs(query(collection(db, "author_snippets"), where("authorId", "==", author.id), limit(60))).catch(() => ({ docs: [] }))
      : Promise.resolve({ docs: [] })
  ]);
  if (ctx.isStale?.()) return;

  // كتب المؤلف رئيسيًا من Firestore + كتبه مشاركًا (غير رئيسي) من الكتالوج
  const primaryBooks = authorBooksSnap.docs
    .map(sanitizePublicBook)
    .filter((b) => b.published !== false);
  const seenBookIds = new Set(primaryBooks.map((b) => b.id));
  const catalogPool = Store.books.length ? Store.books : (await loadCatalogApi().catch(() => [])) || [];
  const coAuthoredBooks = catalogPool.filter((b) =>
    b && b.published !== false && !seenBookIds.has(b.id) &&
    normalizeBookAuthors(b).some((a) => a.id === author.id));
  const authorBooks = [...primaryBooks, ...coAuthoredBooks];

  const snippets = snipsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((s) => s.hiddenByAdmin !== true)
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  const verified = isStrictlyVerifiedAuthor(author);
  const socials = Object.entries(author.socialLinks || {}).filter(([, url]) => Boolean(safeUrl(url)));
  const shareBase = (
    Store.settings.appLinks?.webBaseUrl ||
    window.location.origin + window.location.pathname
  ).replace(/\/+$/, "");
  const canonicalUrl = `${shareBase}/?p=author&id=${encodeURIComponent(author.id)}`;

  updateSeoMeta({
    title: `${author.name} | ${Store.labels.siteName}`,
    description: (author.bio || `جميع كتب ومقتطفات المؤلف ${author.name}.`).slice(0, 155),
    image: author.avatarUrl || author.bannerUrl || Store.branding.ogImageUrl || "./assets/icon.svg",
    canonicalUrl,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Person",
      name: author.name,
      description: author.bio || undefined,
      image: author.avatarUrl || undefined,
      url: canonicalUrl
    }
  });

  const shareAuthorPage = async (triggerBtn = null) => {
    if (triggerBtn?.dataset.busy === "1") return;
    if (triggerBtn) {
      triggerBtn.dataset.busy = "1";
      triggerBtn.disabled = true;
      triggerBtn.setAttribute("aria-busy", "true");
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: author.name, url: canonicalUrl });
        return;
      }
      if (!navigator.clipboard?.writeText) throw new Error("unavailable");
      await navigator.clipboard.writeText(canonicalUrl);
      if (triggerBtn) triggerActionBurst(triggerBtn, "#16A34A");
      showToast("تم نسخ رابط صفحة المؤلف.", "success");
    } catch (err) {
      if (err?.name === "AbortError") return;
      try {
        if (!navigator.clipboard?.writeText) throw new Error("unavailable");
        await navigator.clipboard.writeText(canonicalUrl);
        if (triggerBtn) triggerActionBurst(triggerBtn, "#16A34A");
        showToast("تم نسخ رابط صفحة المؤلف.", "success");
      } catch (_) {
        showToast("تعذر نسخ رابط صفحة المؤلف تلقائياً.", "warning", 3000);
      }
    } finally {
      if (triggerBtn) {
        delete triggerBtn.dataset.busy;
        triggerBtn.disabled = false;
        triggerBtn.removeAttribute("aria-busy");
      }
    }
  };

  const syncContextualDock = () => {
    const followingNow = Store.followedAuthors.has(author.id);
    setContextualDock?.([
      { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("authors") },
      {
        id: "follow",
        icon: followingNow ? "user-check" : "user-plus",
        label: followingNow ? "متابَع" : "تابعه",
        showText: true,
        variant: followingNow ? "liked" : "primary",
        onClick: (dockBtn) => handleToggleFollow(dockBtn)
      },
      {
        id: "share",
        icon: "share-2",
        label: "مشاركة",
        onClick: (dockBtn) => shareAuthorPage(dockBtn)
      }
    ]);
  };

  const handleToggleFollow = (triggerBtn) => {
    const pageFollowBtn = container.querySelector("#btn-follow-author");
    const targetBtn = triggerBtn || pageFollowBtn;

    return runButtonAction(
      targetBtn,
      async () => {
        const res = await toggleFollowAuthor(author.id);
        if (res?.requiresLogin) {
          promptLogin("سجّل دخولك عشان تتابع الكاتب وتوصلك أخباره أول بأول.");
          return { requiresLogin: true };
        }
        if (res?.busy) return false;

        const nowFollowing = Boolean(res?.following);
        author.followersCount = Math.max(
          0,
          Number(author.followersCount || 0) + (nowFollowing ? 1 : -1)
        );

        const countEl = container.querySelector("#author-followers-count");
        if (countEl) countEl.textContent = `${author.followersCount} متابع`;

        showToast(
          nowFollowing ? `أصبحت تتابع ${author.name}.` : `تم إلغاء متابعة ${author.name}.`,
          nowFollowing ? "success" : "info",
          2500
        );

        setTimeout(() => {
          if (!container.isConnected) return;
          if (pageFollowBtn) {
            pageFollowBtn.className = `btn ${nowFollowing ? "btn-ghost" : "btn-primary"}`;
            pageFollowBtn.innerHTML = `
              <i data-lucide="${nowFollowing ? "user-check" : "user-plus"}"></i>
              <span>${nowFollowing ? "تتابع المؤلف" : "تابع المؤلف"}</span>
            `;
            refreshIcons(pageFollowBtn);
          }
          syncContextualDock();
        }, 650);

        return true;
      },
      {
        loadingText: "جاري التحديث...",
        doneText: Store.followedAuthors.has(author.id) ? "تم الإلغاء" : "تمت المتابعة",
        doneIcon: "check",
        doneDuration: 650,
        burst: !Store.followedAuthors.has(author.id),
        burstColor: "#16A34A",
        restoreAfter: false
      }
    );
  };

  const isFollowing = Store.followedAuthors.has(author.id);
  syncContextualDock();

  const modeClass =
    Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";

  container.innerHTML = `
    <!-- بطاقة المؤلف ببنر علوي على أسلوب X وأيقونات تواصل أصلية -->
    <section class="glass-card" style="overflow:hidden;">
      <div style="height:175px;overflow:hidden;background:var(--bg-paper-alt);">
        <img src="${escapeHtml(safeUrl(authorBannerSrc(author)))}" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;" />
      </div>

      <div style="padding:0 22px 22px;margin-top:-50px;position:relative;z-index:2;">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;">
            <img src="${escapeHtml(authorAvatarSrc(author))}" style="width:100px;height:100px;border-radius:50%;object-fit:cover;border:4px solid var(--sfq-surface, #fff);background:var(--sfq-surface, #fff);box-shadow:var(--glass-shadow);" alt="${escapeHtml(author.name)}" decoding="async" width="100" height="100" />
            <div style="padding-top:50px;">
              <h1 style="font-size:clamp(1.35rem,2.6vw,1.62rem);display:flex;align-items:center;gap:7px;">
                <span>${escapeHtml(author.name)}</span>
                ${verified ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
              </h1>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                <span class="badge badge-brand tabular-nums">
                  <i data-lucide="book-open"></i>
                  <span>${authorBooks.length} إصدار</span>
                </span>
                <span class="badge badge-neutral tabular-nums">
                  <i data-lucide="users"></i>
                  <span id="author-followers-count">${safeCount(author.followersCount)} متابع</span>
                </span>
                ${showSnippetsTab && snippets.length > 0 ? `
                  <span class="badge badge-neutral tabular-nums">
                    <i data-lucide="quote"></i>
                    <span>${snippets.length} مقتطف</span>
                  </span>
                ` : ""}
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:12px;">
            <button type="button" class="btn author-follow-neutral ${isFollowing ? "is-following" : ""}" id="btn-follow-author">
              <i data-lucide="${isFollowing ? "user-check" : "user-plus"}"></i>
              <span>${isFollowing ? "تتابع المؤلف" : "تابع المؤلف"}</span>
            </button>
            ${socials.map(([key, url]) => {
              const meta = getSocialMeta(key);
              return `
                <a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener" class="icon-only-btn" aria-label="${escapeHtml(meta.label)}" title="${escapeHtml(meta.label)}">
                  ${meta.iconHtml}
                </a>
              `;
            }).join("")}
            <a class="btn btn-ghost" href="${escapeHtml(saadOpenInAppUrl(saadAuthorPath(author.id), Store.settings.appLinks || {}, navigator.userAgent || ""))}" aria-label="افتح صفحة المؤلف في تطبيق SAAD">
              <i data-lucide="smartphone"></i>
              <span>افتح في SAAD</span>
            </a>
            <button type="button" class="icon-only-btn" id="btn-share-author-page" aria-label="مشاركة صفحة المؤلف" title="مشاركة">
              <i data-lucide="share-2"></i>
            </button>
          </div>
        </div>

        <p style="color:var(--text-secondary);line-height:1.85;margin-top:16px;padding-top:14px;border-top:1px solid var(--glass-border);">
          ${escapeHtml(author.bio || "كاتب ومؤلف في دار صفقات كتابية للنشر والتوزيع.")}
        </p>
        ${verified ? "" : `
          <p style="margin-top:10px;">
            <button type="button" class="link-btn" id="btn-author-verify-request" style="font-size:0.88rem;color:var(--brand-text,#A3243A);display:inline-flex;align-items:center;gap:6px;">
              <i data-lucide="badge-check" style="width:15px;height:15px;"></i>
              <span>هل أنت هذا الكاتب؟ وثّق حسابك</span>
            </button>
          </p>
        `}
      </div>
    </section>

    ${authorContracts.length > 0 ? `
      <section class="glass-card section-card">
        <div class="section-header" style="margin-bottom:10px;">
          <h2 class="section-title"><i data-lucide="file-signature"></i><span>تعاقدات المؤلف مع الدار</span></h2>
          <a class="btn btn-ghost btn-sm" href="?p=contracts"><span>كل التعاقدات</span><i data-lucide="arrow-left"></i></a>
        </div>
        <div class="contract-chips">
          ${authorContracts.map((c) => `<a class="contract-chip" href="${escapeHtml(contractHref(c.id))}"><i data-lucide="file-signature"></i><span>${escapeHtml(c.title || "إعلان تعاقد")}</span></a>`).join("")}
        </div>
      </section>
    ` : ""}

    <!-- تبويبات إصدارات المؤلف ومقتطفاته -->
    <div class="pills-strip" role="tablist">
      <button type="button" class="pill-btn ${authorDetailTab === "books" ? "active" : ""}" data-au-tab="books" role="tab">
        <i data-lucide="book-open"></i>
        <span>إصداراته (${authorBooks.length})</span>
      </button>
      ${showSnippetsTab ? `
        <button type="button" class="pill-btn ${authorDetailTab === "snippets" ? "active" : ""}" data-au-tab="snippets" role="tab">
          <i data-lucide="quote"></i>
          <span>مقتطفات وتحديثات الكاتب (${snippets.length})</span>
        </button>
      ` : ""}
    </div>

    ${authorDetailTab === "books" ? (
      authorBooks.length === 0
        ? `
          <div class="glass-card empty-state">
            <i data-lucide="book-open"></i>
            <p>لسّه مفيش إصدارات منشورة للمؤلف ده.</p>
          </div>
        `
        : `<div class="books-grid ${modeClass}">${authorBooks.map(buildBookCardHtml).join("")}</div>`
    ) : (
      snippets.length === 0
        ? `
          <div class="glass-card empty-state">
            <i data-lucide="quote"></i>
            <p>الكاتب لسه ما نشرش مقتطفات أو تحديثات هنا.</p>
          </div>
        `
        : `
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${snippets.map((sn) => `
              <article class="glass-card section-card" style="padding:16px 18px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <i data-lucide="quote" style="width:16px;height:16px;color:var(--brand-500);"></i>
                    <strong>${escapeHtml(author.name)}</strong>
                    ${verified ? verifiedBadgeHtml() : ""}
                  </div>
                  <small class="text-muted" style="display:inline-flex;align-items:center;gap:4px;">
                    <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                    <span>${formatDateArabic(sn.createdAt)}</span>
                  </small>
                </div>
                <p style="white-space:pre-line;line-height:1.88;color:var(--text-primary);font-size:0.96rem;">
                  ${escapeHtml(sn.text || "")}
                </p>
              </article>
            `).join("")}
          </div>
        `
    )}
  `;

  container.querySelectorAll("[data-au-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      authorDetailTab = btn.getAttribute("data-au-tab");
      renderDetail(container, { ...ctx, _internalTabSwitch: true });
    });
  });

  const followBtn = container.querySelector("#btn-follow-author");
  followBtn?.addEventListener("click", () => handleToggleFollow(followBtn));

  container.querySelector("#btn-author-verify-request")?.addEventListener("click", () => {
    const message = [
      "السلام عليكم دار صفقات كتابية،",
      "أنا الكاتب/ة [الاسم]، وأرغب في توثيق حسابي ككاتب لدى الدار.",
      "بريدي الإلكتروني: [البريد]",
      "أرجو إرشادي إلى الخطوات التالية، وشكراً لكم."
    ].join("\n");
    openModal({
      title: "توثيق حساب الكاتب",
      icon: "badge-check",
      bodyHtml: `
        <p style="line-height:1.9;color:var(--text-secondary);">
          تواصل مع دار صفقات كتابية عبر قنوات التواصل الرسمية للدار، وأرسل لها
          الرسالة التالية بعد تعبئة اسمك وبريدك الإلكتروني مكان [الاسم] و[البريد].
          ستتحقق الدار من هويتك وأعمالك ثم ترد عليك بالخطوات التالية.
        </p>
        <div class="form-group" style="margin-top:14px;">
          <label class="form-label" for="verify-request-message">رسالة جاهزة للإرسال</label>
          <textarea id="verify-request-message" class="form-control" rows="5" readonly>${escapeHtml(message)}</textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-ghost" id="btn-verify-request-close">إغلاق</button>
        <button type="button" class="btn btn-primary" id="btn-verify-request-copy">
          <i data-lucide="copy"></i><span>نسخ الرسالة</span>
        </button>
      `
    });
    document.getElementById("btn-verify-request-close")?.addEventListener("click", closeModal);
    document.getElementById("btn-verify-request-copy")?.addEventListener("click", async () => {
      const field = document.getElementById("verify-request-message");
      try {
        await navigator.clipboard.writeText(field?.value || message);
        showToast("تم نسخ الرسالة، عبّئ اسمك وبريدك ثم أرسلها إلى الدار.", "success");
      } catch (_) {
        field?.focus();
        field?.select();
        showToast("حدّدنا الرسالة لك، انسخها يدوياً ثم أرسلها إلى الدار.", "info", 3000);
      }
    });
  });

  const shareBtn = container.querySelector("#btn-share-author-page");
  shareBtn?.addEventListener("click", () => shareAuthorPage(shareBtn));

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}
