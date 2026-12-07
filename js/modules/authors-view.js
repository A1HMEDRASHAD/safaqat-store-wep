import {
  db,
  collection,
  getDocs,
  query,
  where
} from "../core/firebase-client.js";
import {
  Store,
  ensureAllAuthors,
  ensureAuthorById,
  toggleFollowAuthor
} from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  formatDateArabic,
  updateSeoMeta,
  verifiedBadgeHtml
} from "../core/ui.js";

const SOCIAL_ICON_MAP = {
  facebook: { icon: "facebook", label: "فيسبوك" },
  instagram: { icon: "instagram", label: "إنستغرام" },
  x: { icon: "twitter", label: "إكس" },
  tiktok: { icon: "clapperboard", label: "تيك توك" },
  youtube: { icon: "youtube", label: "يوتيوب" }
};

let authorDetailTab = "books"; // books | snippets

export async function renderList(container, ctx) {
  const { navigate } = ctx;
  await ensureAllAuthors();

  updateSeoMeta({
    title: `${Store.labels.authorsSection} | ${Store.labels.siteName}`,
    description: `تعرّف على مؤلفي وكتّاب ${Store.labels.siteName} وتابع أحدث إصداراتهم ومقتطفاتهم.`,
    image: Store.branding.ogImageUrl || Store.branding.logoUrl || "./assets/icon-512.png"
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="feather"></i>
        <span>${escapeHtml(Store.labels.authorsSection)} (${Store.authors.length})</span>
      </h1>
      <input
        type="search"
        id="authors-smart-filter"
        class="form-control"
        style="max-width:270px;"
        placeholder="دوّر على اسم المؤلف..."
      />
    </div>

    <div id="authors-cards-grid" class="cards-grid"></div>
  `;

  const paint = (q = "") => {
    const low = q.trim().toLowerCase();
    const list = Store.authors.filter((a) => !low || `${a.name || ""} ${a.bio || ""}`.toLowerCase().includes(low));
    const grid = container.querySelector("#authors-cards-grid");

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="glass-card empty-state" style="grid-column:1/-1;">
          <i data-lucide="feather"></i>
          <p>ملقيناش مؤلفين بالاسم ده حالياً.</p>
        </div>
      `;
      refreshIcons(grid);
      return;
    }

    grid.innerHTML = list.map((a) => {
      const booksCount = Store.books.filter((b) => b.authorId === a.id).length;
      const verified = a.isVerified || Boolean(a.linkedEmail);
      return `
        <article class="glass-card" style="overflow:hidden;cursor:pointer;display:flex;flex-direction:column;" data-open-author="${escapeHtml(a.id)}">
          <div style="height:68px;background:${a.bannerUrl ? `url('${escapeHtml(a.bannerUrl)}') center/cover` : "linear-gradient(135deg,var(--brand-500),var(--brand-600))"};"></div>
          <div style="padding:0 16px 16px;margin-top:-28px;display:flex;flex-direction:column;gap:8px;flex:1;">
            <div style="display:flex;align-items:flex-end;gap:12px;">
              ${a.avatarUrl
                ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:62px;height:62px;border-radius:50%;object-fit:cover;border:3px solid #fff;background:#fff;flex-shrink:0;" alt="${escapeHtml(a.name)}" loading="lazy" />`
                : `<div style="width:62px;height:62px;border-radius:50%;background:var(--brand-500);color:#fff;font-weight:800;font-size:1.4rem;display:flex;align-items:center;justify-content:center;border:3px solid #fff;flex-shrink:0;">${escapeHtml((a.name || "م").charAt(0))}</div>`
              }
              <div style="padding-top:30px;min-width:0;">
                <h2 style="font-size:1.05rem;display:flex;align-items:center;gap:5px;">
                  <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.name)}</span>
                  ${verified ? verifiedBadgeHtml() : ""}
                </h2>
              </div>
            </div>
            <p class="text-muted" style="font-size:0.84rem;line-height:1.6;">
              ${escapeHtml((a.bio || "كاتب ومؤلف في دار صفقات كتابية.").slice(0, 110))}
            </p>
            <div style="margin-top:auto;display:flex;gap:6px;flex-wrap:wrap;padding-top:4px;">
              <span class="badge badge-brand">${booksCount} إصدار</span>
              <span class="badge badge-neutral">${a.followersCount || 0} متابع</span>
            </div>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-open-author]").forEach((card) => {
      card.addEventListener("click", () => navigate(`author/${card.getAttribute("data-open-author")}`));
    });
    refreshIcons(grid);
  };

  paint();
  container.querySelector("#authors-smart-filter")?.addEventListener("input", (e) => paint(e.target.value));
  refreshIcons(container);
}

export async function renderDetail(container, ctx) {
  const { id, navigate, promptLogin, setContextualDock } = ctx;
  const author = await ensureAuthorById(id);

  if (!author) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="feather"></i>
        <p>ملقيناش صفحة المؤلف ده.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-au>رجوع للمؤلفين</button>
      </div>
    `;
    container.querySelector("[data-back-au]")?.addEventListener("click", () => navigate("authors"));
    refreshIcons(container);
    return;
  }

  const showSnippetsTab = Store.settings.visibility?.authorSnippets !== false;
  if (!showSnippetsTab) authorDetailTab = "books";

  const [authorBooksSnap, snipsSnap] = await Promise.all([
    getDocs(query(collection(db, "books"), where("authorId", "==", author.id))).catch(() => ({ docs: [] })),
    showSnippetsTab
      ? getDocs(query(collection(db, "author_snippets"), where("authorId", "==", author.id))).catch(() => ({ docs: [] }))
      : Promise.resolve({ docs: [] })
  ]);

  const authorBooks = authorBooksSnap.docs
    .map((d) => {
      const { ebookKey, ebookUrl, ...safe } = d.data();
      return { id: d.id, ...safe };
    })
    .filter((b) => b.published !== false);

  const snippets = snipsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((s) => s.hiddenByAdmin !== true)
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  const isFollowing = Store.followedAuthors.has(author.id);
  const verified = author.isVerified || Boolean(author.linkedEmail);
  const socials = Object.entries(author.socialLinks || {}).filter(([, url]) => Boolean(url));
  const shareBase = (Store.settings.appLinks?.webBaseUrl || window.location.origin + window.location.pathname).replace(/\/+$/, "");
  const canonicalUrl = `${shareBase}/?p=author&id=${encodeURIComponent(author.id)}`;

  updateSeoMeta({
    title: `${author.name} | ${Store.labels.siteName}`,
    description: (author.bio || `جميع كتب ومقتطفات المؤلف ${author.name}.`).slice(0, 155),
    image: author.avatarUrl || author.bannerUrl || Store.branding.ogImageUrl || "./assets/icon-512.png",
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

  // الشريط السفلي المتكيّف لصفحة المؤلف
  setContextualDock?.([
    { id: "back", icon: "arrow-right", label: "رجوع", onClick: () => navigate("authors") },
    {
      id: "follow",
      icon: isFollowing ? "user-check" : "user-plus",
      label: isFollowing ? "متابَع" : "تابعه",
      showText: true,
      variant: isFollowing ? "" : "primary",
      onClick: () => document.getElementById("btn-follow-author")?.click()
    },
    {
      id: "share",
      icon: "share-2",
      label: "مشاركة",
      onClick: async () => {
        if (navigator.share) {
          navigator.share({ title: author.name, url: canonicalUrl }).catch(() => {});
        } else {
          await navigator.clipboard?.writeText(canonicalUrl).catch(() => {});
          showToast("اتنسخ رابط صفحة المؤلف!", "success");
        }
      }
    }
  ]);

  const modeClass = Store.viewMode === "shelf" ? "shelf-mode" : Store.viewMode === "list" ? "list-mode" : "";

  container.innerHTML = `
    <!-- بطاقة المؤلف ببنر علوي على أسلوب X -->
    <section class="glass-card" style="overflow:hidden;">
      <div style="height:165px;background:${author.bannerUrl ? `url('${escapeHtml(author.bannerUrl)}') center/cover` : "linear-gradient(135deg,var(--brand-500),var(--brand-600))"};"></div>

      <div style="padding:0 22px 22px;margin-top:-46px;">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;">
            ${author.avatarUrl
              ? `<img src="${escapeHtml(author.avatarUrl)}" style="width:98px;height:98px;border-radius:50%;object-fit:cover;border:4px solid #fff;background:#fff;box-shadow:var(--glass-shadow);" alt="${escapeHtml(author.name)}" />`
              : `<div style="width:98px;height:98px;border-radius:50%;background:linear-gradient(135deg,var(--brand-500),var(--brand-600));color:#fff;font-weight:800;font-size:2.3rem;display:flex;align-items:center;justify-content:center;border:4px solid #fff;">${escapeHtml((author.name || "م").charAt(0))}</div>`
            }
            <div style="padding-top:48px;">
              <h1 style="font-size:1.55rem;display:flex;align-items:center;gap:7px;">
                <span>${escapeHtml(author.name)}</span>
                ${verified ? verifiedBadgeHtml("مؤلف موثّق لدى الدار") : ""}
              </h1>
              <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
                <span class="badge badge-brand">${authorBooks.length} إصدار</span>
                <span class="badge badge-neutral">${author.followersCount || 0} متابع</span>
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:12px;">
            <button type="button" class="btn ${isFollowing ? "btn-ghost" : "btn-primary"}" id="btn-follow-author">
              <i data-lucide="${isFollowing ? "user-check" : "user-plus"}"></i>
              <span>${isFollowing ? "بتابع المؤلف" : "تابع المؤلف"}</span>
            </button>
            ${socials.map(([key, url]) => {
              const meta = SOCIAL_ICON_MAP[key] || { icon: "globe", label: key };
              return `
                <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="icon-only-btn" aria-label="${meta.label}">
                  <i data-lucide="${meta.icon}"></i>
                </a>
              `;
            }).join("")}
          </div>
        </div>

        <p style="color:var(--text-secondary);line-height:1.8;margin-top:14px;">
          ${escapeHtml(author.bio || "كاتب ومؤلف في دار صفقات كتابية للنشر والتوزيع.")}
        </p>
      </div>
    </section>

    <!-- تبويبات إصدارات المؤلف ومقتطفاته -->
    <div class="pills-strip">
      <button type="button" class="pill-btn ${authorDetailTab === "books" ? "active" : ""}" data-au-tab="books">
        <i data-lucide="book-open"></i>
        <span>إصداراته (${authorBooks.length})</span>
      </button>
      ${showSnippetsTab ? `
        <button type="button" class="pill-btn ${authorDetailTab === "snippets" ? "active" : ""}" data-au-tab="snippets">
          <i data-lucide="quote"></i>
          <span>مقتطفات وتحديثات الكاتب (${snippets.length})</span>
        </button>
      ` : ""}
    </div>

    ${authorDetailTab === "books" ? (
      authorBooks.length === 0
        ? `<div class="glass-card empty-state"><i data-lucide="book-open"></i><p>لسّه مفيش إصدارات منشورة للمؤلف ده.</p></div>`
        : `<div class="books-grid ${modeClass}">${authorBooks.map(buildBookCardHtml).join("")}</div>`
    ) : (
      snippets.length === 0
        ? `<div class="glass-card empty-state"><i data-lucide="quote"></i><p>الكاتب لسه ما نشرش مقتطفات أو تحديثات هنا.</p></div>`
        : `
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${snippets.map((sn) => `
              <article class="glass-card section-card" style="padding:16px 18px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <strong>${escapeHtml(author.name)}</strong>
                    ${verified ? verifiedBadgeHtml() : ""}
                  </div>
                  <small class="text-muted">${formatDateArabic(sn.createdAt)}</small>
                </div>
                <p style="white-space:pre-line;line-height:1.85;color:var(--text-primary);font-size:0.96rem;">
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
      renderDetail(container, ctx);
    });
  });

  container.querySelector("#btn-follow-author")?.addEventListener("click", async () => {
    const res = await toggleFollowAuthor(author.id);
    if (res.requiresLogin) return promptLogin("سجّل دخولك عشان تتابع الكاتب وتوصلك أخباره أول بأول.");
    author.followersCount = Math.max(0, Number(author.followersCount || 0) + (res.following ? 1 : -1));
    showToast(res.following ? `بقيت تتابع ${author.name}!` : `ألغيت متابعة ${author.name}.`, "info");
    renderDetail(container, ctx);
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}
