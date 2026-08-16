/**
 * Relationship Analyzer Agent — صفر AI بالكامل
 * يفحص كل ملف عن أسطر import/require، ويبني خريطة: أي ملف يعتمد على أي ملف.
 * هذا يكشف "الملفات المركزية" (اللي أغلب المشروع يعتمد عليها) بمنطق حسابي بحت.
 */

/**
 * يستخرج كل الـ imports/requires من محتوى ملف واحد
 */
function extractImports(content) {
  const imports = [];

  // يغطي: import X from '...'، import { X } from '...'، const X = require('...')
  const patterns = [
    /import\s+.*?\s+from\s+['"](.+?)['"]/g,
    /require\(['"](.+?)['"]\)/g,
    /import\(['"](.+?)['"]\)/g, // dynamic import
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const importPath = match[1];
      // نتجاهل مكتبات خارجية (ما تبدأ بـ . أو /)، نركز بس على ملفات المشروع الداخلية
      if (importPath.startsWith(".") || importPath.startsWith("/")) {
        imports.push(importPath);
      }
    }
  }

  return imports;
}

/**
 * يحاول يحل مسار نسبي (relative) لمسار كامل مطابق بالفهرس
 */
function resolveImportPath(importPath, currentFilePath, allFilePaths) {
  // نبني المسار المطلق التقريبي بناءً على مكان الملف الحالي
  const currentDir = currentFilePath.split("/").slice(0, -1).join("/");
  const segments = (currentDir + "/" + importPath).split("/");

  const resolved = [];
  for (const seg of segments) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") resolved.pop();
    else resolved.push(seg);
  }
  const basePath = resolved.join("/");

  // نجرب امتدادات شائعة لو المسار ما فيه امتداد صريح
  const candidates = [basePath, `${basePath}.js`, `${basePath}.jsx`, `${basePath}.ts`, `${basePath}.tsx`, `${basePath}/index.js`];

  for (const candidate of candidates) {
    if (allFilePaths.includes(candidate)) return candidate;
  }

  return null; // ما قدرنا نطابقه (يمكن مكتبة خارجية أو مسار معقد)
}

/**
 * يبني خريطة العلاقات الكاملة للمشروع
 */
function buildRelationshipMap(indexedFiles) {
  const allPaths = indexedFiles.map((f) => f.path);
  const edges = []; // كل عنصر: { from, to }
  const dependencyCount = {}; // كم ملف يعتمد على هذا الملف (in-degree)

  for (const file of indexedFiles) {
    const imports = extractImports(file.content);

    for (const imp of imports) {
      const resolved = resolveImportPath(imp, file.path, allPaths);
      if (resolved && resolved !== file.path) {
        edges.push({ from: file.path, to: resolved });
        dependencyCount[resolved] = (dependencyCount[resolved] || 0) + 1;
      }
    }
  }

  // الملفات "المركزية" — اللي أكثر عدد ملفات ثانية تعتمد عليها
  const centralFiles = Object.entries(dependencyCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([path, count]) => ({ path, dependentsCount: count }));

  return {
    edges,
    dependencyCount,
    centralFiles,
    totalConnections: edges.length,
  };
}

/**
 * يبني نص مبسّط لخريطة العلاقات (يفيد لتغذية الـ AI بمعلومات دقيقة ومختصرة)
 */
function buildRelationshipSummaryText(relationshipMap) {
  if (relationshipMap.centralFiles.length === 0) {
    return "ما لقينا علاقات import/require واضحة بين الملفات.";
  }

  const centralText = relationshipMap.centralFiles
    .map((f) => `- ${f.path} (يعتمد عليه ${f.dependentsCount} ملف)`)
    .join("\n");

  const edgesText = relationshipMap.edges
    .slice(0, 30) // نحد العدد عشان الـ prompt ما يصير ضخم
    .map((e) => `${e.from} → ${e.to}`)
    .join("\n");

  return `الملفات الأكثر مركزية بالمشروع (أكثر ملفات تعتمد عليها):\n${centralText}\n\nعلاقات الاستيراد المكتشفة (عينة):\n${edgesText}`;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildRelationshipMap, extractImports, buildRelationshipSummaryText };
}
