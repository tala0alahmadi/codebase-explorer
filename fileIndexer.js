/**
 * File Indexer Agent — صفر AI بالكامل
 * ياخذ قائمة ملفات مرفوعة من المتصفح، ويبني فهرس حقيقي:
 * شجرة المجلدات، أنواع الملفات، الأحجام، وتصنيف أولي لكل ملف.
 */

// امتدادات نتجاهلها (مو كود فعلي، أو ثقيلة بدون فايدة للتحليل)
const IGNORED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico", ".woff", ".woff2", ".ttf", ".lock"];
const IGNORED_FOLDERS = ["node_modules", ".git", "dist", "build", ".next", "coverage"];

/**
 * يصنف الملف حسب اسمه ومساره — تصنيف أولي بسيط بالقواعد (صفر AI)
 */
function classifyFile(relativePath) {
  const lowerPath = relativePath.toLowerCase();
  const fileName = lowerPath.split("/").pop();

  if (fileName === "package.json") return "config";
  if (fileName === "readme.md") return "documentation";
  if (lowerPath.includes("/test/") || lowerPath.includes("/tests/") || fileName.includes(".test.") || fileName.includes(".spec.")) return "test";
  if (lowerPath.includes("/components/")) return "component";
  if (lowerPath.includes("/services/") || lowerPath.includes("/api/")) return "service";
  if (lowerPath.includes("/models/")) return "model";
  if (lowerPath.includes("/utils/") || lowerPath.includes("/helpers/")) return "utility";
  if (lowerPath.includes("/routes/") || lowerPath.includes("/controllers/")) return "route";
  if (fileName.endsWith(".css") || fileName.endsWith(".scss")) return "style";
  if (fileName.endsWith(".json")) return "config";

  return "other";
}

/**
 * يتحقق هل الملف يستاهل يتفهرس (مو صورة، مو بمجلد متجاهل)
 */
function shouldIndexFile(relativePath) {
  const lowerPath = relativePath.toLowerCase();

  for (const folder of IGNORED_FOLDERS) {
    if (lowerPath.includes(`/${folder}/`) || lowerPath.startsWith(`${folder}/`)) {
      return false;
    }
  }

  for (const ext of IGNORED_EXTENSIONS) {
    if (lowerPath.endsWith(ext)) return false;
  }

  return true;
}

/**
 * يبني فهرس كامل من قائمة الملفات (كل ملف فيه: path, content, size)
 */
function buildFileIndex(files) {
  const indexed = [];
  const skippedCount = { total: 0 };

  for (const file of files) {
    if (!shouldIndexFile(file.path)) {
      skippedCount.total++;
      continue;
    }

    indexed.push({
      path: file.path,
      content: file.content,
      size: file.content.length,
      lineCount: file.content.split("\n").length,
      category: classifyFile(file.path),
      extension: "." + (file.path.split(".").pop() || ""),
    });
  }

  return {
    files: indexed,
    stats: buildStats(indexed),
    skippedCount: skippedCount.total,
  };
}

/**
 * يحسب إحصائيات حقيقية عن الفهرس — كل شي أرقام محسوبة، صفر AI
 */
function buildStats(indexedFiles) {
  const stats = {
    totalFiles: indexedFiles.length,
    totalLines: 0,
    byCategory: {},
    byExtension: {},
    largestFiles: [],
  };

  for (const file of indexedFiles) {
    stats.totalLines += file.lineCount;

    stats.byCategory[file.category] = (stats.byCategory[file.category] || 0) + 1;
    stats.byExtension[file.extension] = (stats.byExtension[file.extension] || 0) + 1;
  }

  // أكبر 5 ملفات (بعدد الأسطر) — عادة أهم نقطة انطلاق للفهم
  stats.largestFiles = [...indexedFiles]
    .sort((a, b) => b.lineCount - a.lineCount)
    .slice(0, 5)
    .map((f) => ({ path: f.path, lineCount: f.lineCount }));

  return stats;
}

/**
 * يبني تمثيل نصي لشجرة المجلدات (يفيد لعرضها وللـ prompt لاحقًا)
 */
function buildTreeText(indexedFiles) {
  const paths = indexedFiles.map((f) => f.path).sort();
  return paths.join("\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildFileIndex, classifyFile, shouldIndexFile, buildTreeText };
}
