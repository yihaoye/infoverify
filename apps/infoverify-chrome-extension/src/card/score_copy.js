// Names of the details that a text does not give.
const MISSING = {
  en: { amounts: "amounts", names: "exact names", roughTime: "time", where: "place", why: "why", how: "how", evidence: "named source", meaning: "comparison", who: "who", what: "what happened" },
  es: { amounts: "cantidades", names: "nombres exactos", roughTime: "cuándo", where: "dónde", why: "por qué", how: "cómo", evidence: "fuente", meaning: "comparación", who: "quién", what: "qué ocurrió" },
  ja: { amounts: "数量", names: "正確な名称", roughTime: "時期", where: "場所", why: "理由", how: "方法", evidence: "情報源", meaning: "比較", who: "誰", what: "出来事" },
  zh: { amounts: "数量", names: "准确名称", roughTime: "时间", where: "地点", why: "原因", how: "方式", evidence: "来源", meaning: "对比", who: "是谁", what: "发生了什么" }
};

// ---------- Localized names and reasons for the scores on the card ----------
// Each reason id matches a part built in modules/scoring.js. Ratings and lists of
// websites come from modules/weights.js and modules/site_lists.js.
export const SCORE_COPY = {
  en: {
    overall: "Evidence score",
    overallNote: "Based on coverage, sources and how concrete the text is. Not the chance that it is true.",
    insufficient: "Not enough coverage to score",
    rules: { cross_validation: "Cross-validation", source_reputation: "Source reputation", detail_richness: "Detail" },
    about: {
      cross_validation: "Do independent publishers report the same thing?",
      source_reputation: "How reliable the page's website and the publishers found usually are. This says nothing about this one text.",
      detail_richness: "How concrete is the text? Exact amounts and names count most, who did what counts least. Vague texts are harder to catch out. Concrete does not mean true."
    },
    facts: {
      heading: "Facts used for the search",
      unjudged: { label: "Not judged", about: "This language can only be judged with a translation, so it does not count towards the score." }
    },
    sources: {
      page: "This website",
      found: "Publishers found",
      split: "This website counts for two thirds, the publishers found for one third.",
      supporting: "Only publishers that support the text count.",
      unconfirmed: "Whether they agree with the text was not checked, so good publishers do not raise the score.",
      average: "Several ratings of one website are averaged.",
      unrated: (names) => `No rating: ${names.join(", ")}`,
      states: {
        unrated: { label: "No rating", about: "Nobody has rated this website, so it does not count." },
        platform: { label: "Open platform", about: "Anyone can post here, so the website says nothing. Look at who wrote it. It does not count." },
        failed: { label: "Not found", about: "It is not on the built-in list, and the online lists could not be read this time. It does not count." }
      },
      editors: { en: "English Wikipedia editors", zh: "Chinese Wikipedia editors", fr: "French Wikipedia editors", vi: "Vietnamese Wikipedia editors" },
      levels: {
        reliable: "generally reliable",
        mixed: "depends on the content",
        replaceable: "better sources preferred",
        unreliable: "generally unreliable",
        deprecated: "not to be used"
      },
      colon: ": ",
      rating: (by, level) => `${by}: ${level}`
    },
    reasons: {
      base: () => "Starting points",
      noEvidence: () => "No usable report",
      support: (n) => `Publishers that support it: ${n}`,
      related: (n) => `Publishers with related reports, stance unknown: ${n}`,
      contradict: (n) => `Publishers that deny or contradict it: ${n}`,
      days: (n) => `Different publication days: ${n}`,
      details: (n, items) => `Details that other publishers give too: ${items.join(", ")}`,
      amounts: (n, items) => `Amounts: ${items.join(", ")}`,
      names: (n, items) => `Exact names, formulas or codes: ${items.join(", ")}`,
      exactTime: (n, items) => `Exact time: ${items.join(", ")}`,
      roughTime: (n, items) => `Rough time: ${items.join(", ")}`,
      where: (n, items) => `Place: ${items.join(", ")}`,
      why: () => "Says why",
      how: () => "Says how",
      evidence: (n, items) => `Named source: ${items.join(", ")}`,
      meaning: () => "Compares or explains the figures",
      who: () => "Says who or what it is about",
      what: () => "Says what happened",
      vague: (n, items) => `Vague or sensational wording: ${items.join(", ")}`,
      opinion: () => "Mostly opinion",
      missing: (n, items) => `Not given: ${items.map((id) => MISSING.en[id]).join(", ")}`,
      modelAverage: () => "Averaged with Gemini's judgement",
      modelOnly: () => "Gemini's judgement"
    }
  },
  es: {
    overall: "Puntuación de respaldo",
    overallNote: "Según cobertura, fuentes y lo concreto que es el texto. No es la probabilidad de que sea cierto.",
    insufficient: "Cobertura insuficiente para puntuar",
    rules: { cross_validation: "Validación cruzada", source_reputation: "Reputación de fuentes", detail_richness: "Detalle" },
    about: {
      cross_validation: "¿Lo publican medios independientes?",
      source_reputation: "La fiabilidad habitual del sitio de la página y de los medios encontrados. No dice nada de este texto en concreto.",
      detail_richness: "¿Qué tan concreto es el texto? Lo que más cuenta son las cantidades y los nombres exactos; lo que menos, quién hizo qué. Un texto vago es más difícil de desmentir. Concreto no significa cierto."
    },
    facts: {
      heading: "Hechos usados en la búsqueda",
      unjudged: { label: "Sin evaluar", about: "Este idioma solo se puede evaluar con una traducción, así que no cuenta para la puntuación." }
    },
    sources: {
      page: "Este sitio",
      found: "Medios encontrados",
      split: "Este sitio cuenta dos tercios y los medios encontrados, un tercio.",
      supporting: "Solo cuentan los medios que apoyan el texto.",
      unconfirmed: "No se comprobó si coinciden con el texto, así que los buenos medios no suben la puntuación.",
      average: "Si un sitio tiene varias valoraciones, se usa la media.",
      unrated: (names) => `Sin valorar: ${names.join(", ")}`,
      states: {
        unrated: { label: "Sin valorar", about: "Nadie ha valorado este sitio, así que no cuenta." },
        platform: { label: "Plataforma", about: "Aquí puede publicar cualquiera, así que el sitio no indica nada. Mira quién lo escribió. No cuenta." },
        failed: { label: "Sin datos", about: "No está en la lista incluida y esta vez no se pudieron leer las listas en línea. No cuenta." }
      },
      editors: { en: "Editores de Wikipedia en inglés", zh: "Editores de Wikipedia en chino", fr: "Editores de Wikipedia en francés", vi: "Editores de Wikipedia en vietnamita" },
      levels: {
        reliable: "generalmente fiable",
        mixed: "depende del contenido",
        replaceable: "mejor buscar otra fuente",
        unreliable: "generalmente no fiable",
        deprecated: "no debe usarse"
      },
      colon: ": ",
      rating: (by, level) => `${by}: ${level}`
    },
    reasons: {
      base: () => "Puntos iniciales",
      noEvidence: () => "Ningún artículo utilizable",
      support: (n) => `Medios que lo apoyan: ${n}`,
      related: (n) => `Medios con artículos relacionados, postura desconocida: ${n}`,
      contradict: (n) => `Medios que lo niegan o contradicen: ${n}`,
      days: (n) => `Días de publicación distintos: ${n}`,
      details: (n, items) => `Detalles que también dan otros medios: ${items.join(", ")}`,
      amounts: (n, items) => `Cantidades: ${items.join(", ")}`,
      names: (n, items) => `Nombres exactos, fórmulas o códigos: ${items.join(", ")}`,
      exactTime: (n, items) => `Momento exacto: ${items.join(", ")}`,
      roughTime: (n, items) => `Momento aproximado: ${items.join(", ")}`,
      where: (n, items) => `Lugar: ${items.join(", ")}`,
      why: () => "Dice por qué",
      how: () => "Dice cómo",
      evidence: (n, items) => `Fuente con nombre: ${items.join(", ")}`,
      meaning: () => "Compara o explica las cifras",
      who: () => "Dice de quién o de qué trata",
      what: () => "Dice qué ocurrió",
      vague: (n, items) => `Expresiones vagas o sensacionalistas: ${items.join(", ")}`,
      opinion: () => "Sobre todo opinión",
      missing: (n, items) => `No se indica: ${items.map((id) => MISSING.es[id]).join(", ")}`,
      modelAverage: () => "Promedio con la valoración de Gemini",
      modelOnly: () => "Valoración de Gemini"
    }
  },
  ja: {
    overall: "裏付けスコア",
    overallNote: "報道の量、情報源、文章の具体性による点数です。正しい確率ではありません。",
    insufficient: "情報が足りないため採点できません",
    rules: { cross_validation: "クロス検証", source_reputation: "情報源の評判", detail_richness: "具体性" },
    about: {
      cross_validation: "複数の独立した媒体が報じているか",
      source_reputation: "このページのサイトと見つかった媒体が普段どれだけ信頼できるか。この文章そのものの評価ではありません。",
      detail_richness: "どれだけ具体的に書かれているか。正確な数量や名称を最も重く、「誰が何をしたか」は最も軽く見ます。あいまいな文章ほど嘘を見抜きにくいためです。具体的でも事実とは限りません。"
    },
    facts: {
      heading: "検索に使った事実",
      unjudged: { label: "判定なし", about: "この言語は翻訳がないと判定できないため、総合点には含めません。" }
    },
    sources: {
      page: "このサイト",
      found: "見つかった媒体",
      split: "このサイトが3分の2、見つかった媒体が3分の1を占めます。",
      supporting: "文章を支持する媒体だけを数えます。",
      unconfirmed: "文章と一致するかは確認していないため、評判の良い媒体があっても加点しません。",
      average: "複数の評価があるサイトは平均しています。",
      unrated: (names) => `評価なし：${names.join("、")}`,
      states: {
        unrated: { label: "評価なし", about: "このサイトの評価はないため、計算に含めません。" },
        platform: { label: "投稿サイト", about: "誰でも投稿できるため、サイトからは判断できません。投稿者を確認してください。計算に含めません。" },
        failed: { label: "確認できず", about: "内蔵リストになく、オンラインのリストも今回は読み込めませんでした。計算に含めません。" }
      },
      editors: { en: "英語版ウィキペディア編集者", zh: "中国語版ウィキペディア編集者", fr: "フランス語版ウィキペディア編集者", vi: "ベトナム語版ウィキペディア編集者" },
      levels: {
        reliable: "おおむね信頼できる",
        mixed: "内容による",
        replaceable: "他の情報源が望ましい",
        unreliable: "おおむね信頼できない",
        deprecated: "使用すべきでない"
      },
      colon: "：",
      rating: (by, level) => `${by}：${level}`
    },
    reasons: {
      base: () => "基本点",
      noEvidence: () => "利用できる報道なし",
      support: (n) => `支持する媒体：${n}`,
      related: (n) => `関連記事のある媒体（立場は不明）：${n}`,
      contradict: (n) => `否定・反論する媒体：${n}`,
      days: (n) => `異なる掲載日：${n}`,
      details: (n, items) => `ほかの媒体も伝えている詳細：${items.join("、")}`,
      amounts: (n, items) => `数量：${items.join("、")}`,
      names: (n, items) => `正確な名称・化学式・番号：${items.join("、")}`,
      exactTime: (n, items) => `正確な日時：${items.join("、")}`,
      roughTime: (n, items) => `おおよその時期：${items.join("、")}`,
      where: (n, items) => `場所：${items.join("、")}`,
      why: () => "理由がある",
      how: () => "方法がある",
      evidence: (n, items) => `名前のある情報源：${items.join("、")}`,
      meaning: () => "数値の比較や意味がある",
      who: () => "誰・何についてかが分かる",
      what: () => "何が起きたかが分かる",
      vague: (n, items) => `あいまい・扇情的な表現：${items.join("、")}`,
      opinion: () => "ほとんどが意見",
      missing: (n, items) => `書かれていないもの：${items.map((id) => MISSING.ja[id]).join("、")}`,
      modelAverage: () => "Gemini の評価との平均",
      modelOnly: () => "Gemini の評価"
    }
  },
  zh: {
    overall: "依据评分",
    overallNote: "看报道多少、来源信誉，以及文字写得有多具体，不是“为真的概率”。",
    insufficient: "资料不足，暂不评分",
    rules: { cross_validation: "交叉验证", source_reputation: "来源信誉", detail_richness: "具体性" },
    about: {
      cross_validation: "有没有多家独立媒体报道同一件事",
      source_reputation: "当前网站和搜到的媒体平时靠不靠谱，不代表这段文字本身的真假。",
      detail_richness: "文字写得有多具体。准确的数量和名称分量最重，“谁做了什么”分量最轻。话越空洞，越难抓住漏洞。写得具体不等于是真的。"
    },
    facts: {
      heading: "用来搜索的事实",
      unjudged: { label: "暂不评分", about: "这种语言要有翻译才能判断，所以这一项不计入总分。" }
    },
    sources: {
      page: "当前网站",
      found: "搜到的媒体",
      split: "当前网站占三分之二，搜到的媒体占三分之一。",
      supporting: "只算支持这段文字的媒体。",
      unconfirmed: "没有判断它们是否支持这段文字，所以媒体信誉再好也不会加分。",
      average: "同一网站有多个评级时取平均分。",
      unrated: (names) => `暂无评级：${names.join("、")}`,
      states: {
        unrated: { label: "暂无评级", about: "没有人给这个网站评过级，所以不计入。" },
        platform: { label: "开放平台", about: "这里谁都能发内容，网站本身说明不了什么，请看是谁发的。不计入。" },
        failed: { label: "没查到", about: "内置列表里没有这个网站，这次也没能读取网上的列表。不计入。" }
      },
      editors: { en: "英文维基百科编辑", zh: "中文维基百科编辑", fr: "法文维基百科编辑", vi: "越南文维基百科编辑" },
      levels: {
        reliable: "通常可靠",
        mixed: "看具体内容",
        replaceable: "最好换用其他来源",
        unreliable: "通常不可靠",
        deprecated: "不应使用"
      },
      colon: "：",
      rating: (by, level) => `${by}：${level}`
    },
    reasons: {
      base: () => "起始分",
      noEvidence: () => "没有可用的报道",
      support: (n) => `支持的媒体：${n} 家`,
      related: (n) => `有相关报道、立场未知的媒体：${n} 家`,
      contradict: (n) => `否认或反对的媒体：${n} 家`,
      days: (n) => `报道分布在 ${n} 个日期`,
      details: (n, items) => `其他媒体也提到的细节：${items.join("、")}`,
      amounts: (n, items) => `数量：${items.join("、")}`,
      names: (n, items) => `准确的名称、化学式或编号：${items.join("、")}`,
      exactTime: (n, items) => `准确时间：${items.join("、")}`,
      roughTime: (n, items) => `大致时间：${items.join("、")}`,
      where: (n, items) => `地点：${items.join("、")}`,
      why: () => "说明了原因",
      how: () => "说明了方式",
      evidence: (n, items) => `有名有姓的来源：${items.join("、")}`,
      meaning: () => "有对比或说明数字的含义",
      who: () => "说清了是谁或什么",
      what: () => "说清了发生了什么",
      vague: (n, items) => `空洞或煽动的说法：${items.join("、")}`,
      opinion: () => "主要是观点",
      missing: (n, items) => `没有写明：${items.map((id) => MISSING.zh[id]).join("、")}`,
      modelAverage: () => "与 Gemini 的判断取平均",
      modelOnly: () => "Gemini 的判断"
    }
  }
};
