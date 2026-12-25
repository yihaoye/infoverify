// ---------- Localized names and reasons for the scores on the card ----------
// Each reason id matches a part built in panel/modules/scoring.js.
export const SCORE_COPY = {
  en: {
    overall: "Evidence score",
    overallNote: "Based on coverage, sources and detail. Not the chance that it is true.",
    insufficient: "Not enough coverage to score",
    rules: { cross_validation: "Cross-validation", reproducibility: "Reproducibility", detail_richness: "Detail" },
    about: {
      cross_validation: "Do independent publishers report the same thing?",
      reproducibility: "Is it reported repeatedly, over time, by credible sources?",
      detail_richness: "Does the text give details that can be checked?"
    },
    reasons: {
      base: () => "Starting points",
      noEvidence: () => "No usable report",
      support: (n) => `Publishers that support it: ${n}`,
      related: (n) => `Publishers with related reports, stance unknown: ${n}`,
      contradict: (n) => `Publishers that deny or contradict it: ${n}`,
      days: (n) => `Different publication days: ${n}`,
      page: () => "Reputation of the page's website",
      articles: (n) => `Reports: ${n}`,
      publishers: (n) => `Different publishers: ${n}`,
      credible: (n) => `Publishers rated credible: ${n}`,
      length: () => "Length of the text",
      numbers: (n) => `Specific numbers: ${n}`,
      fullDates: (n) => `Full dates: ${n}`,
      markers: () => "Percentages, amounts or abbreviations",
      modelAverage: () => "Averaged with Gemini's judgement"
    }
  },
  es: {
    overall: "Puntuación de respaldo",
    overallNote: "Según cobertura, fuentes y detalle. No es la probabilidad de que sea cierto.",
    insufficient: "Cobertura insuficiente para puntuar",
    rules: { cross_validation: "Validación cruzada", reproducibility: "Reproducibilidad", detail_richness: "Detalle" },
    about: {
      cross_validation: "¿Lo publican medios independientes?",
      reproducibility: "¿Se repite en el tiempo y en fuentes fiables?",
      detail_richness: "¿El texto da detalles que se puedan comprobar?"
    },
    reasons: {
      base: () => "Puntos iniciales",
      noEvidence: () => "Ningún artículo utilizable",
      support: (n) => `Medios que lo apoyan: ${n}`,
      related: (n) => `Medios con artículos relacionados, postura desconocida: ${n}`,
      contradict: (n) => `Medios que lo niegan o contradicen: ${n}`,
      days: (n) => `Días de publicación distintos: ${n}`,
      page: () => "Reputación del sitio de la página",
      articles: (n) => `Artículos: ${n}`,
      publishers: (n) => `Medios distintos: ${n}`,
      credible: (n) => `Medios considerados fiables: ${n}`,
      length: () => "Longitud del texto",
      numbers: (n) => `Cifras concretas: ${n}`,
      fullDates: (n) => `Fechas completas: ${n}`,
      markers: () => "Porcentajes, importes o siglas",
      modelAverage: () => "Promedio con la valoración de Gemini"
    }
  },
  ja: {
    overall: "裏付けスコア",
    overallNote: "報道の量、情報源、具体性による点数です。正しい確率ではありません。",
    insufficient: "情報が足りないため採点できません",
    rules: { cross_validation: "クロス検証", reproducibility: "再現性", detail_richness: "具体性" },
    about: {
      cross_validation: "複数の独立した媒体が報じているか",
      reproducibility: "信頼できる媒体が継続して報じているか",
      detail_richness: "確認できる具体的な情報があるか"
    },
    reasons: {
      base: () => "基本点",
      noEvidence: () => "利用できる報道なし",
      support: (n) => `支持する媒体：${n}`,
      related: (n) => `関連記事のある媒体（立場は不明）：${n}`,
      contradict: (n) => `否定・反論する媒体：${n}`,
      days: (n) => `異なる掲載日：${n}`,
      page: () => "このページのサイトの評価",
      articles: (n) => `記事数：${n}`,
      publishers: (n) => `異なる媒体：${n}`,
      credible: (n) => `信頼性が高いとされる媒体：${n}`,
      length: () => "文章の長さ",
      numbers: (n) => `具体的な数値：${n}`,
      fullDates: (n) => `年月日のそろった日付：${n}`,
      markers: () => "割合、金額、略語",
      modelAverage: () => "Gemini の評価との平均"
    }
  },
  zh: {
    overall: "依据评分",
    overallNote: "看报道多少、来源和内容细节，不是“为真的概率”。",
    insufficient: "资料不足，暂不评分",
    rules: { cross_validation: "交叉验证", reproducibility: "可重复性", detail_richness: "具体性" },
    about: {
      cross_validation: "有没有多家独立媒体报道同一件事",
      reproducibility: "是否有可靠的媒体在不同时间反复报道",
      detail_richness: "文字里有没有可以核对的细节"
    },
    reasons: {
      base: () => "起始分",
      noEvidence: () => "没有可用的报道",
      support: (n) => `支持的媒体：${n} 家`,
      related: (n) => `有相关报道、立场未知的媒体：${n} 家`,
      contradict: (n) => `否认或反对的媒体：${n} 家`,
      days: (n) => `报道分布在 ${n} 个日期`,
      page: () => "当前网页所属网站的信誉",
      articles: (n) => `报道：${n} 篇`,
      publishers: (n) => `不同媒体：${n} 家`,
      credible: (n) => `信誉较好的媒体：${n} 家`,
      length: () => "文字长度",
      numbers: (n) => `具体数字：${n} 个`,
      fullDates: (n) => `完整日期：${n} 个`,
      markers: () => "百分比、金额或缩写",
      modelAverage: () => "与 Gemini 的判断取平均"
    }
  }
};
