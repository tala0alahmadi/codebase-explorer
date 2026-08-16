/**
 * Explainer Agent — يستدعي Gemini API باستدعاء أساسي عادي (بدون Search grounding).
 * هذا الاستدعاء البسيط لا يعتمد على خاصية البحث المقيدة، فحصته أعلى بكثير وأكثر استقرارًا.
 *
 * ياخذ البيانات المهيكلة (فهرس الملفات + خريطة العلاقات، جاهزة من الوكلاء السابقين)
 * ويحولها لشرح نصي مفهوم — هذا هو الجزء الوحيد اللي فيه AI بكل النظام.
 */

const GEMINI_MODEL = "gemini-3.1-flash-lite"; // موديل متاح فعليًا لحسابات جديدة، استدعاء عادي بدون Search grounding فحصته ممتازة
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

/**
 * يبني الـ prompt من بيانات حقيقية (فهرس + علاقات) — دقيق ومحدد، مو سؤال عام
 */
function buildExplanationPrompt(fileIndex, relationshipMap, userQuestion) {
  const treeText = fileIndex.files.map((f) => `${f.path} (${f.category}, ${f.lineCount} سطر)`).join("\n");
  const relSummary = buildRelationshipSummaryText(relationshipMap);

  const statsText = `إجمالي الملفات: ${fileIndex.stats.totalFiles}
إجمالي الأسطر: ${fileIndex.stats.totalLines}
التصنيفات: ${JSON.stringify(fileIndex.stats.byCategory)}`;

  const questionPart = userQuestion
    ? `سؤال المستخدمة تحديدًا: "${userQuestion}"\nركزي إجابتك على هذا السؤال بالذات، مستخدمة البيانات أدناه كمرجع.`
    : `اعطيني نظرة عامة شاملة عن المشروع، تصلح كدليل بداية لمطور جديد ينضم للفريق.`;

  return `أنتِ مساعدة تشرح بنية مشروع برمجي لمطورة. عندك بيانات حقيقية مستخرجة من فحص فعلي للكود (مو تخمين):

=== إحصائيات المشروع ===
${statsText}

=== شجرة الملفات مع التصنيف ===
${treeText}

=== خريطة العلاقات بين الملفات ===
${relSummary}

${questionPart}

اكتبي شرح واضح ومنظم بالعربي، معتمدة فقط على البيانات أعلاه. لو البيانات ما تكفي للإجابة على جزء معين، قولي بوضوح "المعلومة مو واضحة من الملفات المتاحة" بدل ما تخمّني.`;
}

/**
 * يستدعي Gemini API باستدعاء عادي بسيط — دالة عامة قابلة لإعادة الاستخدام لأي prompt
 */
async function callGemini(prompt) {
  if (typeof GEMINI_API_KEY === "undefined" || !GEMINI_API_KEY || GEMINI_API_KEY === "ضعي_مفتاحك_هنا") {
    throw new Error("لازم تحطين مفتاح Gemini API بملف config.js أول");
  }

  const requestBody = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4 },
  };

  const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error("تفاصيل الخطأ الكاملة:", JSON.stringify(errorData, null, 2));
    throw new Error(`فشل استدعاء Gemini API: ${response.status} - ${errorData.error?.message || "خطأ غير معروف"}`);
  }

  const data = await response.json();
  const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!textContent) {
    throw new Error("رد Gemini ما فيه محتوى نصي متوقع");
  }

  return textContent;
}

/**
 * يستدعي Gemini لشرح المشروع عمومًا أو الإجابة عن سؤال محدد
 */
async function explainCodebase(fileIndex, relationshipMap, userQuestion) {
  const prompt = buildExplanationPrompt(fileIndex, relationshipMap, userQuestion);
  return callGemini(prompt);
}

/**
 * يبني الـ prompt لتحليل خطأ برمجي — ياخذ الملفات المرشحة (من Bug Locator) فقط
 * مو كل المشروع، عشان التحليل يكون مركّز ودقيق
 */
function buildBugAnalysisPrompt(errorMessage, candidateFiles) {
  const filesText = candidateFiles
    .map((f) => `--- الملف: ${f.path} (درجة الاشتباه: ${f.suspicionScore}) ---\n${f.content}`)
    .join("\n\n");

  return `أنتِ مساعدة تحلل خطأ برمجي لمطورة. عندك رسالة الخطأ + أقوى الملفات المرشحة (رشحها بحث نصي حقيقي عن كلمات مفتاحية من رسالة الخطأ، مو تخمين).

=== رسالة الخطأ ===
${errorMessage}

=== الملفات المرشحة (الأكثر احتمالاً تكون سبب المشكلة) ===
${filesText}

حللي المشكلة واكتبي بالعربي:
1. السبب المحتمل للخطأ (بناءً على الكود الفعلي أعلاه، مو تخمين عام)
2. أي سطر أو جزء بالكود تحديدًا يبدو المصدر
3. اقتراح حل واضح

لو الملفات المتاحة ما تكفي لتأكيد السبب، قولي بوضوح "الأدلة المتاحة غير كافية للجزم، لكن الاحتمال الأقرب هو..." بدل ما تجزمي بثقة زايدة.`;
}

/**
 * يستدعي Gemini لتحليل خطأ برمجي بناءً على الملفات المرشحة
 */
async function analyzeBug(errorMessage, candidateFiles) {
  if (candidateFiles.length === 0) {
    throw new Error("ما فيه ملفات مرشحة للتحليل — جربي تعيدين صياغة رسالة الخطأ بمصطلحات أوضح");
  }

  const prompt = buildBugAnalysisPrompt(errorMessage, candidateFiles);
  return callGemini(prompt);
}

/**
 * يبني الـ prompt لخطة تنفيذ ميزة جديدة — ياخذ الملفات ذات الصلة (من Feature Planner)
 */
function buildFeaturePlanPrompt(featureDescription, plannerResult, fileIndex) {
  const filesText = plannerResult.relevantFiles
    .map((f) => `--- ${f.path} (تصنيف: ${f.category}, درجة الصلة: ${f.relevanceScore}) ---`)
    .join("\n");

  const categoryText = Object.entries(plannerResult.projectCategorySummary || {})
    .map(([cat, count]) => `${cat}: ${count} ملف`)
    .join("، ");

  const matchNote = plannerResult.hasStrongMatch
    ? "فيه ملفات موجودة بالفعل مرتبطة بهذي الميزة (شوفي القائمة تحت) — على الأغلب تحتاجين تعدّلين فيها."
    : "ما لقينا ملف موجود بوضوح مرتبط بهذي الميزة — على الأغلب تحتاجين تنشئين ملفات جديدة.";

  return `أنتِ مساعدة تخطط لإضافة ميزة جديدة لمشروع برمجي حقيقي. عندك بيانات فعلية من فحص الكود (مو تخمين):

=== الميزة المطلوبة ===
"${featureDescription}"

=== تصنيفات المشروع الحالية ===
${categoryText}

=== ${matchNote} ===
${filesText || "لا يوجد ملفات مطابقة بوضوح"}

اكتبي خطة تنفيذ بالعربي تتضمن:
1. الملفات الموجودة التي على الأغلب تحتاج تعديل (لو فيه)، ولماذا بالتحديد
2. ملفات جديدة مقترح إنشاؤها (لو الميزة تحتاج ذلك)، مع اسم مقترح يتماشى مع نمط تسمية المشروع الحالي
3. خطوات تنفيذ مرتبة ومنطقية (3 إلى 6 خطوات)

لو المعلومات المتاحة غير كافية للجزم بمكان معين، قولي بوضوح "يفضل مراجعة بنية المشروع يدويًا للتأكد" بدل التخمين الجازم.`;
}

/**
 * يستدعي Gemini لبناء خطة تنفيذ ميزة جديدة
 */
async function planFeatureImplementation(featureDescription, plannerResult, fileIndex) {
  const prompt = buildFeaturePlanPrompt(featureDescription, plannerResult, fileIndex);
  return callGemini(prompt);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { explainCodebase, buildExplanationPrompt, analyzeBug, buildBugAnalysisPrompt, planFeatureImplementation, buildFeaturePlanPrompt };
}
