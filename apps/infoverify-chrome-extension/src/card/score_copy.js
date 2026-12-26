// ---------- Localized names and reasons for the scores on the card ----------
// Each reason id matches a part built in modules/scoring.js. Ratings and lists of
// websites come from modules/weights.js and modules/site_lists.js.
export const SCORE_COPY = {
  en: {
    overall: "Evidence score",
    overallNote: "Based on coverage, website and whether it states facts. Not the chance that it is true.",
    insufficient: "Not enough coverage to score",
    rules: { cross_validation: "Cross-validation", site_credibility: "Website", detail_richness: "Detail" },
    about: {
      cross_validation: "Do independent publishers report the same thing?",
      site_credibility: "How reliable is the website of this page in general? This says nothing about this one text.",
      detail_richness: "Does the text state something that can be looked up? More detail does not raise the score."
    },
    facts: {
      heading: "Facts used for the search",
      unjudged: { label: "Not judged", about: "This language can only be judged with a translation, so it does not count towards the score." }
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
        deprecated: "not to be used"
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
      opinion: () => "Mostly opinion, nothing to look up",
      vague: () => "No clear person, event or figure found",
      who: () => "Says who or what it is about",
      what: () => "Says what happened",
      extent: () => "Gives a time or a number",
      modelAverage: () => "Averaged with Gemini's judgement",
      modelOnly: () => "Gemini's judgement"
    }
  },
  es: {
    overall: "Puntuación de respaldo",
    overallNote: "Según cobertura, sitio web y si afirma hechos comprobables. No es la probabilidad de que sea cierto.",
    insufficient: "Cobertura insuficiente para puntuar",
    rules: { cross_validation: "Validación cruzada", site_credibility: "Sitio web", detail_richness: "Detalle" },
    about: {
      cross_validation: "¿Lo publican medios independientes?",
      site_credibility: "¿Es fiable en general el sitio de esta página? No dice nada de este texto en concreto.",
      detail_richness: "¿El texto afirma algo que se pueda comprobar? Más detalles no suben la puntuación."
    },
    facts: {
      heading: "Hechos usados en la búsqueda",
      unjudged: { label: "Sin evaluar", about: "Este idioma solo se puede evaluar con una traducción, así que no cuenta para la puntuación." }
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
        deprecated: "no debe usarse"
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
      opinion: () => "Sobre todo opinión, nada que comprobar",
      vague: () => "No se encontró una persona, un hecho o una cifra clara",
      who: () => "Dice de quién o de qué trata",
      what: () => "Dice qué ocurrió",
      extent: () => "Da una fecha o una cifra",
      modelAverage: () => "Promedio con la valoración de Gemini",
      modelOnly: () => "Valoración de Gemini"
    }
  },
  ja: {
    overall: "裏付けスコア",
    overallNote: "報道の量、サイト、確かめられる事実の有無による点数です。正しい確率ではありません。",
    insufficient: "情報が足りないため採点できません",
    rules: { cross_validation: "クロス検証", site_credibility: "サイトの信頼性", detail_richness: "具体性" },
    about: {
      cross_validation: "複数の独立した媒体が報じているか",
      site_credibility: "このページのサイトは一般に信頼できるか。この文章そのものの評価ではありません。",
      detail_richness: "調べて確かめられる事実が書かれているか。細かい情報が多くても点数は上がりません。"
    },
    facts: {
      heading: "検索に使った事実",
      unjudged: { label: "判定なし", about: "この言語は翻訳がないと判定できないため、総合点には含めません。" }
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
        deprecated: "使用すべきでない"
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
      opinion: () => "ほとんどが意見で、確かめられる事実なし",
      vague: () => "明確な人物、出来事、数値が見つからない",
      who: () => "誰・何についてかが分かる",
      what: () => "何が起きたかが分かる",
      extent: () => "時期や数値がある",
      modelAverage: () => "Gemini の評価との平均",
      modelOnly: () => "Gemini の評価"
    }
  },
  zh: {
    overall: "依据评分",
    overallNote: "看报道多少、网站，以及有没有能查证的事实，不是“为真的概率”。",
    insufficient: "资料不足，暂不评分",
    rules: { cross_validation: "交叉验证", site_credibility: "网站可信度", detail_richness: "具体性" },
    about: {
      cross_validation: "有没有多家独立媒体报道同一件事",
      site_credibility: "当前网页所属的网站平时靠不靠谱，不代表这段文字本身的真假",
      detail_richness: "文字里有没有能查证的事实。细节再多也不会加分。"
    },
    facts: {
      heading: "用来搜索的事实",
      unjudged: { label: "暂不评分", about: "这种语言要有翻译才能判断，所以这一项不计入总分。" }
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
        deprecated: "不应使用"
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
      opinion: () => "主要是观点，没有能查证的事实",
      vague: () => "没有找出明确的人、事或数字",
      who: () => "说清了是谁或什么",
      what: () => "说清了发生了什么",
      extent: () => "有时间或数字",
      modelAverage: () => "与 Gemini 的判断取平均",
      modelOnly: () => "Gemini 的判断"
    }
  }
};
