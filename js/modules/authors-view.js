import { Store, toggleFollowAuthor } from "../core/store.js";
import { buildBookCardHtml, bindBookCardEvents } from "./home-view.js";
import {
  refreshIcons,
  escapeHtml,
  showToast,
  updateSeoMeta
} from "../core/ui.js";

const SOCIAL_ICON_MAP = {
  facebook: { icon: "facebook", label: "فيسبوك" },
  instagram: { icon: "instagram", label: "إنستغرام" },
  x: { icon: "twitter", label: "إكس" },
  tiktok: { icon: "clapperboard", label: "تيك توك" },
  youtube: { icon: "youtube", label: "يوتيوب" }
};

export async function renderList(container, ctx) {
  const { navigate } = ctx;
  updateSeoMeta({
    title: `${Store.labels.authorsSection} | ${Store.labels.siteName}`,
    description: `تعرّف على مؤلفي وكتّاب ${Store.labels.siteName} وتابع أحدث إصداراتهم.`
  });

  container.innerHTML = `
    <div class="section-header" style="margin-bottom:0;">
      <h1 class="section-title">
        <i data-lucide="feather"></i>
        <span>${escapeHtml(Store.labels.authorsSection)} (${Store.authors.length})</span>
      </h1>
      <input
        type="search"
        id="authors-local-filter"
        class="form-control"
        style="max-width:280px;"
        placeholder="تصفية سريعة باسم المؤلف..."
      />
    </div>

    <div id="authors-cards-wrap" class="cards-grid"></div>
  `;

  const paintCards = (q = "") => {
    const queryText = q.trim().toLowerCase();
    const list = Store.authors.filter((a) => !queryText || (a.name || "").toLowerCase().includes(queryText));
    const wrap = container.querySelector("#authors-cards-wrap");

    if (list.length === 0) {
      wrap.innerHTML = `
        <div class="glass-card empty-state" style="grid-column:1/-1;">
          <i data-lucide="feather"></i>
          <p>لا يوجد مؤلفون مطابقون للبحث.</p>
        </div>
      `;
      refreshIcons(wrap);
      return;
    }

    wrap.innerHTML = list.map((a) => {
      const booksCount = Store.books.filter((b) => b.authorId === a.id).length;
      return `
        <article class="glass-card section-card" style="display:flex;flex-direction:column;gap:12px;cursor:pointer;" data-open-author="${escapeHtml(a.id)}">
          <div style="display:flex;align-items:center;gap:14px;">
            ${a.avatarUrl
              ? `<img src="${escapeHtml(a.avatarUrl)}" style="width:66px;height:66px;border-radius:50%;object-fit:cover;flex-shrink:0;" alt="${escapeHtml(a.name)}" />`
              : `<div style="width:66px;height:66px;border-radius:50%;background:var(--brand-soft);color:var(--brand-600);font-weight:800;font-size:1.5rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${escapeHtml((a.name || "م").charAt(0))}</div>`
            }
            <div>
              <h2 style="font-size:1.08rem;">${escapeHtml(a.name)}</h2>
              <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;">
                <span class="badge badge-brand">${booksCount} إصدار</span>
                <span class="badge badge-neutral">${a.followersCount || 0} متابع</span>
              </div>
            </div>
          </div>
          <p class="text-muted" style="font-size:0.86rem;line-height:1.6;">
            ${escapeHtml((a.bio || "مؤلف وكاتب لدى الدار.").slice(0, 120))}
          </p>
        </article>
      `;
    }).join("");

    wrap.querySelectorAll("[data-open-author]").forEach((card) => {
      card.addEventListener("click", () => navigate(`author/${card.getAttribute("data-open-author")}`));
    });
    refreshIcons(wrap);
  };

  paintCards();
  container.querySelector("#authors-local-filter")?.addEventListener("input", (e) => paintCards(e.target.value));
  refreshIcons(container);
}

export async function renderDetail(container, ctx) {
  const { id, navigate, promptLogin } = ctx;
  const author = Store.authors.find((a) => a.id === id);

  if (!author) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <i data-lucide="feather"></i>
        <p>لم يتم العثور على صفحة هذا المؤلف.</p>
        <button type="button" class="btn btn-primary" style="margin-top:12px;" data-back-authors>دليل المؤلفين</button>
      </div>
    `;
    container.querySelector("[data-back-authors]")?.addEventListener("click", () => navigate("authors"));
    refreshIcons(container);
    return;
  }

  const authorBooks = Store.books.filter((b) => b.authorId === author.id);
  const isFollowing = Store.followedAuthors.has(author.id);
  const socials = Object.entries(author.socialLinks || {}).filter(([, url]) => Boolean(url));

  updateSeoMeta({
    title: `${author.name} | ${Store.labels.siteName}`,
    description: (author.bio || `جميع إصدارات وأعمال المؤلف ${author.name}.`).slice(0, 155),
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Person",
      name: author.name,
      description: author.bio || undefined,
      image: author.avatarUrl || undefined
    }
  });

  container.innerHTML = `
    <div>
      <button type="button" class="icon-only-btn" id="btn-author-back" aria-label="رجوع">
        <i data-lucide="arrow-right"></i>
      </button>
    </div>

    <section class="glass-card section-card">
      <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
        ${author.avatarUrl
          ? `<img src="${escapeHtml(author.avatarUrl)}" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:var(--glass-shadow);" alt="${escapeHtml(author.name)}" />`
          : `<div style="width:96px;height:96px;border-radius:50%;background:linear-gradient(135deg,var(--brand-500),var(--brand-600));color:#fff;font-weight:800;font-size:2.3rem;display:flex;align-items:center;justify-content:center;">${escapeHtml((author.name || "م").charAt(0))}</div>`
        }

        <div style="flex:1;min-width:240px;">
          <h1 style="font-size:1.65rem;">${escapeHtml(author.name)}</h1>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;">
            <span class="badge badge-brand">${authorBooks.length} إصدار منشور</span>
            <span class="badge badge-neutral" id="author-followers-count">${author.followersCount || 0} متابع</span>
          </div>
          <p style="color:var(--text-secondary);line-height:1.75;">
            ${escapeHtml(author.bio || "كاتب ومؤلف في دار صفقات كتابية للنشر والتوزيع.")}
          </p>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px;">
            <button type="button" class="btn ${isFollowing ? "btn-ghost" : "btn-primary"}" id="btn-follow-author">
              <i data-lucide="${isFollowing ? "user-check" : "user-plus"}"></i>
              <span>${isFollowing ? "تتابع هذا المؤلف" : "متابعة المؤلف"}</span>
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
      </div>
    </section>

    <section>
      <div class="section-header">
        <h2 class="section-title">
          <i data-lucide="book-open"></i>
          <span>إصدارات ${escapeHtml(author.name)}</span>
        </h2>
      </div>

      ${authorBooks.length === 0 ? `
        <div class="glass-card empty-state">
          <i data-lucide="book-open"></i>
          <p>لا توجد إصدارات منشورة لهذا المؤلف بعد.</p>
        </div>
      ` : `
        <div class="books-grid">
          ${authorBooks.map(buildBookCardHtml).join("")}
        </div>
      `}
    </section>
  `;

  container.querySelector("#btn-author-back")?.addEventListener("click", () => navigate("authors"));

  container.querySelector("#btn-follow-author")?.addEventListener("click", async () => {
    const res = await toggleFollowAuthor(author.id);
    if (res.requiresLogin) {
      return promptLogin("سجّل دخولك لمتابعة المؤلف واستلام إشعارات إصداراته الجديدة.");
    }
    author.followersCount = Math.max(0, Number(author.followersCount || 0) + (res.following ? 1 : -1));
    showToast(res.following ? `أصبحت تتابع ${author.name}.` : `تم إلغاء متابعة ${author.name}.`, "info");
    renderDetail(container, ctx);
  });

  bindBookCardEvents(container, ctx);
  refreshIcons(container);
}
