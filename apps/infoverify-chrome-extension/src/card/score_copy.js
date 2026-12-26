// ---------- Localized names and reasons for the scores on the card ----------
// Each reason id matches a part built in modules/scoring.js. Ratings and lists of
// websites come from modules/weights.js and modules/site_lists.js.
export const SCORE_COPY = {
  en: {
    overall: "Evidence score",
    overallNote: "Based on coverage, website and detail. Not the chance that it is true.",
    insufficient: "Not enough coverage to score",
    rules: { cross_validation: "Cross-validation", site_credibility: "Website", detail_richness: "Detail" },
    about: {
      cross_validation: "Do independent publishers report the same thing?",
      site_credibility: "How reliable is the website of this page in general? This says nothing about this one text.",
      detail_richness: "Does the text give details that can be checked?"
    },
    site: {
      average: " Websites with several ratings get the average.",
      states: {
        unrated: { label: "No rating", about: "No community we use has rated this website, so it does not count towards the score." },
        platform: { label: "Open platform", about: "Anyone can post here, so the website says nothing. Look at who wrote it. It does not count towards the score." },
        failed: { label: "Not found", about: "It is not on the built-in list, and the online lists could not be read this time. It does not count towards the score." }
      },
      editors: { en: "English Wikipedia editors", zh: "Chinese Wikipedia editors", fr: "French Wikipedia editors", vi: "Vietnamese Wikipedia editors" },
      levels: {
        reliable: "generally reliable",
        mixed: "depends on the content",
        replaceable: "better sources preferred",
        unreliable: "generally unreliable",
        deprecated: "not to be used",
        veryhigh: "very high accuracy",
        high: "high accuracy",
        mostlyfactual: "mostly factual",
        low: "low accuracy",
        verylow: "very low accuracy"
      },
      rating: (by, level) => `${by}: ${level}`
    },
    reasons: {
      base: () => "Starting points",
      noEvidence: () => "No usable report",
      support: (n) => `Publishers that support it: ${n}`,
      related: (n) => `Publishers with related reports, stance unknown: ${n}`,
      contradict: (n) => `Publishers that deny or contradict it: ${n}`,
      days: (n) => `Different publication days: ${n}`,
      length: () => "Length of the text",
      numbers: (n) => `Specific numbers: ${n}`,
      fullDates: (n) => `Full dates: ${n}`,
      markers: () => "Percentages, amounts or abbreviations",
      modelAverage: () => "Averaged with Gemini's judgement"
    }
  },
  es: {
    overall: "Puntuación de respaldo",
    overallNote: "Según cobertura, sitio web y detalle. No es la probabilidad de que sea cierto.",
    insufficient: "Cobertura insuficiente para puntuar",
    rules: { cross_validation: "Validación cruzada", site_credibility: "Sitio web", detail_richness: "Detalle" },
    about: {
      cross_validation: "¿Lo publican medios independientes?",
      site_credibility: "¿Es fiable en general el sitio de esta página? No dice nada de este texto en concreto.",
      detail_richness: "¿El texto da detalles que se puedan comprobar?"
    },
    site: {
      average: " Si hay varias valoraciones, se usa la media.",
      states: {
        unrated: { label: "Sin valorar", about: "Ninguna comunidad consultada ha valorado este sitio, así que no cuenta para la puntuación." },
        platform: { label: "Plataforma", about: "Aquí puede publicar cualquiera, así que el sitio no indica nada. Mira quién lo escribió. No cuenta para la puntuación." },
        failed: { label: "Sin datos", about: "No está en la lista incluida y esta vez no se pudieron leer las listas en línea. No cuenta para la puntuación." }
      },
      editors: { en: "Editores de Wikipedia en inglés", zh: "Editores de Wikipedia en chino", fr: "Editores de Wikipedia en francés", vi: "Editores de Wikipedia en vietnamita" },
      levels: {
        reliable: "generalmente fiable",
        mixed: "depende del contenido",
        replaceable: "mejor buscar otra fuente",
        unreliable: "generalmente no fiable",
        deprecated: "no debe usarse",
        veryhigh: "precisión muy alta",
        high: "precisión alta",
        mostlyfactual: "mayormente veraz",
        low: "precisión baja",
        verylow: "precisión muy baja"
      },
      rating: (by, level) => `${by}: ${level}`
    },
    reasons: {
      base: () => "Puntos iniciales",
      noEvidence: () => "Ningún artículo utilizable",
      support: (n) => `Medios que lo apoyan: ${n}`,
      related: (n) => `Medios con artículos relacionados, postura desconocida: ${n}`,
      contradict: (n) => `Medios que lo niegan o contradicen: ${n}`,
      days: (n) => `Días de publicación distintos: ${n}`,
      length: () => "Longitud del texto",
      numbers: (n) => `Cifras concretas: ${n}`,
      fullDates: (n) => `Fechas completas: ${n}`,
      markers: () => "Porcentajes, importes o siglas",
      modelAverage: () => "Promedio con la valoración de Gemini"
    }
  },
  ja: {
    overall: "裏付けスコア",
    overallNote: "報道の量、サイト、具体性による点数です。正しい確率ではありません。",
    insufficient: "情報が足りないため採点できません",
    rules: { cross_validation: "クロス検証", site_credibility: "サイトの信頼性", detail_richness: "具体性" },
    about: {
      cross_validation: "複数の独立した媒体が報じているか",
      site_credibility: "このページのサイトは一般に信頼できるか。この文章そのものの評価ではありません。",
      detail_richness: "確認できる具体的な情報があるか"
    },
    site: {
      average: "複数の評価は平均しています。",
      states: {
        unrated: { label: "評価なし", about: "参照している評価にこのサイトはありません。総合点には含めません。" },
        platform: { label: "投稿サイト", about: "誰でも投稿できるため、サイトからは判断できません。投稿者を確認してください。総合点には含めません。" },
        failed: { label: "確認できず", about: "内蔵リストになく、オンラインのリストも今回は読み込めませんでした。総合点には含めません。" }
      },
      editors: { en: "英語版ウィキペディア編集者", zh: "中国語版ウィキペディア編集者", fr: "フランス語版ウィキペディア編集者", vi: "ベトナム語版ウィキペディア編集者" },
      levels: {
        reliable: "おおむね信頼できる",
        mixed: "内容による",
        replaceable: "他の情報源が望ましい",
        unreliable: "おおむね信頼できない",
        deprecated: "使用すべきでない",
        veryhigh: "正確性が非常に高い",
        high: "正確性が高い",
        mostlyfactual: "おおむね正確",
        low: "正確性が低い",
        verylow: "正確性が非常に低い"
      },
      rating: (by, level) => `${by}：${level}`
    },
    reasons: {
      base: () => "基本点",
      noEvidence: () => "利用できる報道なし",
      support: (n) => `支持する媒体：${n}`,
      related: (n) => `関連記事のある媒体（立場は不明）：${n}`,
      contradict: (n) => `否定・反論する媒体：${n}`,
      days: (n) => `異なる掲載日：${n}`,
      length: () => "文章の長さ",
      numbers: (n) => `具体的な数値：${n}`,
      fullDates: (n) => `年月日のそろった日付：${n}`,
      markers: () => "割合、金額、略語",
      modelAverage: () => "Gemini の評価との平均"
    }
  },
  zh: {
    overall: "依据评分",
    overallNote: "看报道多少、网站和内容细节，不是“为真的概率”。",
    insufficient: "资料不足，暂不评分",
    rules: { cross_validation: "交叉验证", site_credibility: "网站可信度", detail_richness: "具体性" },
    about: {
      cross_validation: "有没有多家独立媒体报道同一件事",
      site_credibility: "当前网页所属的网站平时靠不靠谱，不代表这段文字本身的真假",
      detail_richness: "文字里有没有可以核对的细节"
    },
    site: {
      average: "；有多个评级时取平均分",
      states: {
        unrated: { label: "暂无评级", about: "我们查的评级里都没有这个网站，所以这一项不计入总分。" },
        platform: { label: "开放平台", about: "这里谁都能发内容，网站本身说明不了什么，请看是谁发的。这一项不计入总分。" },
        failed: { label: "没查到", about: "内置列表里没有这个网站，这次也没能读取网上的列表。这一项不计入总分。" }
      },
      editors: { en: "英文维基百科编辑", zh: "中文维基百科编辑", fr: "法文维基百科编辑", vi: "越南文维基百科编辑" },
      levels: {
        reliable: "通常可靠",
        mixed: "看具体内容",
        replaceable: "最好换用其他来源",
        unreliable: "通常不可靠",
        deprecated: "不应使用",
        veryhigh: "准确度很高",
        high: "准确度高",
        mostlyfactual: "大多属实",
        low: "准确度低",
        verylow: "准确度很低"
      },
      rating: (by, level) => `${by}：${level}`
    },
    reasons: {
      base: () => "起始分",
      noEvidence: () => "没有可用的报道",
      support: (n) => `支持的媒体：${n} 家`,
      related: (n) => `有相关报道、立场未知的媒体：${n} 家`,
      contradict: (n) => `否认或反对的媒体：${n} 家`,
      days: (n) => `报道分布在 ${n} 个日期`,
      length: () => "文字长度",
      numbers: (n) => `具体数字：${n} 个`,
      fullDates: (n) => `完整日期：${n} 个`,
      markers: () => "百分比、金额或缩写",
      modelAverage: () => "与 Gemini 的判断取平均"
    }
  }
};
