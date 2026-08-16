/**
 * Bug Locator Agent — صفر AI بالكامل
 * ياخذ رسالة خطأ (نص)، يستخرج منها كلمات مفتاحية (أسماء متغيرات/دوال محتملة)،
 * ويدور بكل الملفات المفهرسة عن تطابقات، ويرتبها حسب قوة الاحتمال.
 */

// كلمات شائعة بأي رسالة خطأ ما تفيد بالبحث (نتجاهلها)
const STOP_WORDS = new Set([
  "error", "typeerror", "referenceerror", "syntaxerror", "rangeerror",
  "cannot", "read", "property", "of", "undefined", "null", "is", "not",
  "a", "function", "at", "the", "in", "to", "from", "with",
]);

/**
 * يستخرج كلمات مفتاحية محتملة (أسماء متغيرات/دوال) من نص رسالة الخطأ
 */
function extractKeywords(errorMessage) {
  // نستخرج كل الكلمات اللي تشبه أسماء برمجية: أحرف/أرقام/underscore، بدون مسافات
  const rawWords = errorMessage.match(/[a-zA-Z_$][a-zA-Z0-9_$]*/g) || [];

  const keywords = rawWords
    .filter((w) => w.length > 2) // نتجاهل كلمات قصيرة جدًا (ضجيج)
    .filter((w) => !STOP_WORDS.has(w.toLowerCase()))
    .map((w) => w);

  // نشيل التكرار
  return [...new Set(keywords)];
}

/**
 * يحسب كم مرة تكررت كل كلمة مفتاحية بملف معين
 */
function countKeywordOccurrences(content, keyword) {
  const pattern = new RegExp(`\\b${keyword}\\b`, "g");
  const matches = content.match(pattern);
  return matches ? matches.length : 0;
}

/**
 * يبحث بكل الملفات المفهرسة عن الكلمات المفتاحية، ويرتب الملفات حسب قوة التطابق
 */
function locateSuspiciousFiles(fileIndex, errorMessage) {
  const keywords = extractKeywords(errorMessage);

  if (keywords.length === 0) {
    return { keywords: [], candidates: [], message: "ما قدرنا نستخرج كلمات مفتاحية مفيدة من رسالة الخطأ" };
  }

  const candidates = [];

  for (const file of fileIndex.files) {
    let totalMatches = 0;
    const matchedKeywords = [];

    for (const keyword of keywords) {
      const count = countKeywordOccurrences(file.content, keyword);
      if (count > 0) {
        totalMatches += count;
        matchedKeywords.push({ keyword, count });
      }
    }

    if (totalMatches > 0) {
      candidates.push({
        path: file.path,
        totalMatches,
        matchedKeywords,
        // درجة الاحتمال: عدد الكلمات المختلفة المطابقة أهم من التكرار الخام
        // (ملف فيه 3 كلمات مختلفة تطابق أقوى من ملف فيه كلمة وحدة متكررة 10 مرات)
        suspicionScore: matchedKeywords.length * 10 + totalMatches,
      });
    }
  }

  candidates.sort((a, b) => b.suspicionScore - a.suspicionScore);

  return {
    keywords,
    candidates: candidates.slice(0, 5), // أعلى 5 ملفات مرشحة بس
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { locateSuspiciousFiles, extractKeywords, countKeywordOccurrences };
}
