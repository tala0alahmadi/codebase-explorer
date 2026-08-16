/**
 * Feature Planner Agent — صفر AI بالكامل
 * ياخذ وصف ميزة يبيها المستخدم يضيفها، ويدور بالفهرس عن ملفات/كلاسات ذات صلة
 * (بالاسم، بالتصنيف، أو بمحتواها) — تشبه فكرة Bug Locator، لكن هنا نبحث عن
 * "أقرب شي موجود لهذي الميزة" مو "مين سبب الخطأ".
 */

const FEATURE_STOP_WORDS = new Set([
  "أبغى", "أريد", "اضافة", "إضافة", "ميزة", "نظام", "صفحة", "أضيف", "اضيف",
  "using", "with", "add", "feature", "want", "need", "system", "page", "for", "the", "a", "an",
]);

/**
 * يستخرج كلمات مفتاحية من وصف الميزة (عربي/إنجليزي مختلط)
 */
function extractFeatureKeywords(description) {
  // نلتقط كلمات إنجليزية (تشبه أسماء برمجية) وكلمات عربية بشكل منفصل
  const englishWords = description.match(/[a-zA-Z_$][a-zA-Z0-9_$]*/g) || [];
  const arabicWords = description.match(/[\u0600-\u06FF]{3,}/g) || [];

  const keywords = [...englishWords, ...arabicWords]
    .filter((w) => w.length > 2)
    .filter((w) => !FEATURE_STOP_WORDS.has(w.toLowerCase()) && !FEATURE_STOP_WORDS.has(w))
    .filter((w) => !FEATURE_STOP_WORDS.has(w.trim()));

  return [...new Set(keywords)];
}

/**
 * يحسب درجة تشابه بين وصف الميزة وملف معين (بالاسم + المحتوى + التصنيف)
 */
function calculateRelevanceScore(file, keywords) {
  let score = 0;
  const matchedKeywords = [];
  const lowerPath = file.path.toLowerCase();

  for (const keyword of keywords) {
    const lowerKeyword = keyword.toLowerCase();

    // تطابق باسم الملف نفسه — دليل قوي جدًا (وزن أعلى)
    if (lowerPath.includes(lowerKeyword)) {
      score += 30;
      matchedKeywords.push({ keyword, location: "filename" });
      continue;
    }

    // تطابق بمحتوى الملف — دليل متوسط
    const pattern = new RegExp(`\\b${keyword}\\b`, "gi");
    const matches = file.content.match(pattern);
    if (matches) {
      score += matches.length * 5;
      matchedKeywords.push({ keyword, location: "content", count: matches.length });
    }
  }

  return { score, matchedKeywords };
}

/**
 * يحلل وصف الميزة، ويرجع: ملفات موجودة ذات صلة (تحتاج تعديل)،
 * والتصنيفات الأقرب (يفيد لو ما فيه ملف مطابق بالاسم لكن فيه فئة مشابهة)
 */
function planFeature(fileIndex, featureDescription) {
  const keywords = extractFeatureKeywords(featureDescription);

  if (keywords.length === 0) {
    return {
      keywords: [],
      relevantFiles: [],
      message: "ما قدرنا نستخرج كلمات مفتاحية مفيدة من وصف الميزة. جربي تكتبين بشكل أوضح (مثلاً: تسجيل دخول، بحث، دفع).",
    };
  }

  const scored = fileIndex.files
    .map((file) => {
      const { score, matchedKeywords } = calculateRelevanceScore(file, keywords);
      return { path: file.path, category: file.category, relevanceScore: score, matchedKeywords };
    })
    .filter((f) => f.relevanceScore > 0)
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

  const relevantFiles = scored.slice(0, 6);

  // نحسب هل فيه تصنيف قوي بالمشروع (مثلاً "service") قد يفيد كمكان مقترح للميزة الجديدة
  const categoryCounts = {};
  for (const file of fileIndex.files) {
    categoryCounts[file.category] = (categoryCounts[file.category] || 0) + 1;
  }

  return {
    keywords,
    relevantFiles,
    hasStrongMatch: relevantFiles.length > 0 && relevantFiles[0].relevanceScore >= 30,
    projectCategorySummary: categoryCounts,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { planFeature, extractFeatureKeywords, calculateRelevanceScore };
}
