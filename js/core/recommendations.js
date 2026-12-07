import { Store, getInterestMap } from "./store.js";

/**
 * خوارزمية الاقتراحات الذكية للواجهة الرئيسية (توازن بين اهتمامات القارئ، اختيارات الإدارة، والتقييمات)
 */
export function getRecommendedBooks(limitCount = 8) {
  const interests = getInterestMap();

  return [...Store.books]
    .map((book) => {
      let score = 0;
      if (book.isFeatured) score += 28;
      if (book.category && interests[`cat:${book.category}`]) {
        score += Math.min(24, interests[`cat:${book.category}`] * 4);
      }
      if (book.authorId && interests[`au:${book.authorId}`]) {
        score += Math.min(20, interests[`au:${book.authorId}`] * 5);
      }
      if (Store.followedAuthors.has(book.authorId)) score += 16;
      (book.tags || []).forEach((t) => {
        if (interests[`tag:${t}`]) score += Math.min(10, interests[`tag:${t}`] * 2);
      });

      score += Number(book.ratingAvg || 0) * 4;
      score += Math.min(15, Math.log10((book.viewsCount || 0) + (book.readsCount || 0) + 1) * 5);
      return { book, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount)
    .map((x) => x.book);
}

/**
 * خوارزمية «أعمال قد تهمك» أسفل صفحة الكتاب
 */
export function getSimilarBooks(currentBook, limitCount = 6) {
  if (!currentBook) return [];
  const interests = getInterestMap();
  const curTags = new Set((currentBook.tags || []).map((t) => t.toLowerCase()));

  return Store.books
    .filter((b) => b.id !== currentBook.id)
    .map((b) => {
      let score = 0;
      if (b.category && b.category === currentBook.category) score += 30;
      if (b.authorId && b.authorId === currentBook.authorId) score += 24;

      (b.tags || []).forEach((t) => {
        if (curTags.has(t.toLowerCase())) score += 12;
        if (interests[`tag:${t}`]) score += 4;
      });

      if (b.category && interests[`cat:${b.category}`]) score += 8;
      if (b.isFeatured) score += 6;
      score += Number(b.ratingAvg || 0) * 3;
      return { book: b, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount)
    .map((x) => x.book);
}
