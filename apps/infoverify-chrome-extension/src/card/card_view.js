// ---------- What the card next to the selected text says ----------
// Turns a check into plain data; card.js only draws it.
import { resolveOutputLanguage } from "../modules/language.js";
import { OVERALL_WEIGHTS, SITE_RATING_SCORES } from "../modules/weights.js";
import { LISTS } from "../modules/site_lists.js";
import { SCORE_COPY } from "./score_copy.js";
import { sortByStance } from "../modules/stance.js";
import { denyingCount, isWorthInterrupting, outcomeOf } from "../modules/outcome.js";
import { safeHref } from "../modules/utils.js";

const MAX_ITEMS = 3;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export const CARD_COPY = {
  en: {
    stage: { waiting: "Waiting for the earlier checks…", prepare: "Preparing the check…", news: "Searching Google News…", filtering: "Picking out the related articles…", labeling: "Comparing headlines with the text…", refining: "Looking for more articles…", cloud: "Asking Gemini with Google Search…" },
    found: (articles, publishers) => `Found ${plural(articles, "related article", "related articles")} from ${plural(publishers, "publisher", "publishers")}`,
    foundNote: "Related does not mean confirmed. Open them and compare.",
    unfiltered: (articles, publishers) => `Google News returned ${plural(articles, "article", "articles")} from ${plural(publishers, "publisher", "publishers")}`,
    unfilteredNote: {
      needsDownload: "Not filtered yet: the filter model is still downloading. Some may be about something else.",
      downloadFailed: "Not filtered: the filter model could not be downloaded. Some may be about something else.",
      filterDeleted: "Not filtered: the filter model is not downloaded. Some may be about something else.",
      failed: "The filter could not run this time, so some may be about something else."
    },
    none: "No article clearly about this was found",
    noneNote: "That does not make it false. It may be too new, too local, or worded differently.",
    opinion: "This is mostly opinion, so there is little to check",
    opinionNote: "Opinions cannot be confirmed by news. Try selecting a sentence that says what happened.",
    newsDenied: "Google News access is needed to search",
    newsDeniedNote: "Right-click the text again and choose Allow.",
    newsFailed: "Google News could not be searched",
    newsFailedNote: "Please try again in a moment.",
    covered: (publishers) => `Reported by ${plural(publishers, "publisher", "publishers")}`,
    disputed: (denying, publishers) => `${denying} of ${plural(publishers, "publisher", "publishers")} call${denying === 1 ? "s" : ""} it false or a rumor`,
    stanceUnknown: "Whether these articles agree with the text was not checked.",
    translationPending: "Only the original wording was searched. Download the translation to add English news.",
    verdict: { supported: "Gemini: sources support it", contradicted: "Gemini: sources contradict it", unclear: "Gemini: unclear" },
    cloudFound: (sources) => `Gemini found ${plural(sources, "source", "sources")}`,
    cloudNone: "Gemini found no sources for this",
    cloudStances: (support, contradict) => `${support} support, ${contradict} contradict`,
    failed: "The check did not finish",
    tag: { support: "Supports", contradict: "Contradicts" },
    likelyTag: { support: "Likely supports", contradict: "Likely contradicts" },
    moreResults: "More results",
    unrelated: "Probably unrelated",
    searchedFor: "Searched for",
    getTranslation: "Download translation",
    settings: "Open Settings",
    checked: { label: "Checking", edit: "Edit", submit: "Check this instead", question: "What should be checked?" },
    mark: { progress: "Click to see the progress", covered: (publishers) => `Reported by ${publishers} publishers. Click for details.`, disputed: "Publishers call this false or a rumor. Click for details.", mixed: "Most of the publishers found do not deny it, but some do. Click for details.", unclear: "Not enough reports to tell. Click for details.", failed: "The check did not finish. Click for details." },
    badge: { publishers: (count) => plural(count, "publisher", "publishers"), denied: (denying, publishers) => `Called false by ${denying} of ${publishers}`, sources: (count) => plural(count, "source", "sources"), none: "Nothing found", opinion: "Mostly opinion", unfiltered: "Not filtered", notSearched: "Search failed", notFinished: "Not finished" },
    close: "Close"
  },
  es: {
    stage: { waiting: "Esperando a las comprobaciones anteriores…", prepare: "Preparando la comprobación…", news: "Buscando en Google News…", filtering: "Seleccionando los artículos relacionados…", labeling: "Comparando los titulares con el texto…", refining: "Buscando más artículos…", cloud: "Consultando a Gemini con Google Search…" },
    found: (articles, publishers) => `${plural(articles, "artículo relacionado", "artículos relacionados")} de ${plural(publishers, "medio", "medios")}`,
    foundNote: "Relacionado no significa confirmado. Ábrelos y compáralos.",
    unfiltered: (articles, publishers) => `Google News devolvió ${plural(articles, "artículo", "artículos")} de ${plural(publishers, "medio", "medios")}`,
    unfilteredNote: {
      needsDownload: "Aún sin filtrar: el modelo todavía se está descargando. Algunos pueden tratar de otra cosa.",
      downloadFailed: "Sin filtrar: no se pudo descargar el modelo. Algunos pueden tratar de otra cosa.",
      filterDeleted: "Sin filtrar: el modelo no está descargado. Algunos pueden tratar de otra cosa.",
      failed: "El filtro no pudo ejecutarse esta vez: algunos pueden tratar de otra cosa."
    },
    none: "No se encontró ningún artículo que trate claramente de esto",
    noneNote: "Eso no lo hace falso. Puede ser demasiado reciente, demasiado local o estar redactado de otra forma.",
    opinion: "Es sobre todo opinión: hay poco que comprobar",
    opinionNote: "Las noticias no pueden confirmar opiniones. Prueba a seleccionar una frase que diga qué ocurrió.",
    newsDenied: "Se necesita acceso a Google News para buscar",
    newsDeniedNote: "Haz clic derecho otra vez en el texto y elige Permitir.",
    newsFailed: "No se pudo buscar en Google News",
    newsFailedNote: "Vuelve a intentarlo en un momento.",
    covered: (publishers) => `Publicado por ${plural(publishers, "medio", "medios")}`,
    disputed: (denying, publishers) => `${denying} de ${plural(publishers, "medio", "medios")} lo ${denying === 1 ? "desmiente" : "desmienten"} o lo ${denying === 1 ? "llama" : "llaman"} rumor`,
    stanceUnknown: "No se comprobó si estos artículos coinciden con el texto.",
    translationPending: "Solo se buscó con el texto original. Descarga la traducción para añadir noticias en inglés.",
    verdict: { supported: "Gemini: las fuentes lo apoyan", contradicted: "Gemini: las fuentes lo contradicen", unclear: "Gemini: no está claro" },
    cloudFound: (sources) => `Gemini encontró ${plural(sources, "fuente", "fuentes")}`,
    cloudNone: "Gemini no encontró fuentes sobre esto",
    cloudStances: (support, contradict) => `${support} a favor, ${contradict} en contra`,
    failed: "La comprobación no terminó",
    tag: { support: "A favor", contradict: "En contra" },
    likelyTag: { support: "Quizá a favor", contradict: "Quizá en contra" },
    moreResults: "Más resultados",
    unrelated: "Probablemente no relacionados",
    searchedFor: "Búsqueda",
    getTranslation: "Descargar traducción",
    settings: "Abrir ajustes",
    checked: { label: "Comprobando", edit: "Editar", submit: "Comprobar esto", question: "¿Qué se debe comprobar?" },
    mark: { progress: "Haz clic para ver el progreso", covered: (publishers) => `Publicado por ${publishers} medios. Haz clic para ver los detalles.`, disputed: "Hay medios que lo desmienten. Haz clic para ver los detalles.", mixed: "La mayoría de los medios encontrados no lo desmiente, pero alguno sí. Haz clic para ver los detalles.", unclear: "No hay suficientes noticias para saberlo. Haz clic para ver los detalles.", failed: "La comprobación no terminó. Haz clic para ver los detalles." },
    badge: { publishers: (count) => plural(count, "medio", "medios"), denied: (denying, publishers) => `${denying} de ${publishers} lo ${denying === 1 ? "desmiente" : "desmienten"}`, sources: (count) => plural(count, "fuente", "fuentes"), none: "Sin resultados", opinion: "Sobre todo opinión", unfiltered: "Sin filtrar", notSearched: "Falló la búsqueda", notFinished: "No terminó" },
    close: "Cerrar"
  },
  ja: {
    stage: { waiting: "前の確認が終わるのを待っています…", prepare: "確認の準備をしています…", news: "Google News を検索しています…", filtering: "関連する記事を選んでいます…", labeling: "見出しと比較しています…", refining: "さらに記事を探しています…", cloud: "Gemini が Google 検索で調べています…" },
    found: (articles, publishers) => `関連記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    foundNote: "関連があっても、正しいとは限りません。記事を開いて比べてください。",
    unfiltered: (articles, publishers) => `Google News で記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    unfilteredNote: {
      needsDownload: "選別モデルをダウンロード中のため、まだ選別していません。別の話題が含まれる場合があります。",
      downloadFailed: "選別モデルをダウンロードできなかったため、選別していません。別の話題が含まれる場合があります。",
      filterDeleted: "選別モデルがダウンロードされていないため、選別していません。別の話題が含まれる場合があります。",
      failed: "今回は選別できなかったため、別の話題が含まれる場合があります。"
    },
    none: "明らかにこの内容に関する記事は見つかりませんでした",
    noneNote: "誤りという意味ではありません。新しすぎる、地域的すぎる、または表現が違う可能性があります。",
    opinion: "ほとんどが意見のため、確認できることがあまりありません",
    opinionNote: "意見はニュースでは確認できません。何が起きたかを述べた文を選んでみてください。",
    newsDenied: "検索には Google News へのアクセス許可が必要です",
    newsDeniedNote: "もう一度テキストを右クリックし、「許可」を選んでください。",
    newsFailed: "Google News を検索できませんでした",
    newsFailedNote: "しばらくしてからもう一度お試しください。",
    covered: (publishers) => `${publishers} 媒体が報じています`,
    disputed: (denying, publishers) => `${publishers} 媒体のうち ${denying} 媒体が、誤りまたはデマだとしています`,
    stanceUnknown: "これらの記事が内容と一致しているかは確認していません。",
    translationPending: "原文だけで検索しました。翻訳をダウンロードすると、英語のニュースも検索します。",
    verdict: { supported: "Gemini：情報源が支持しています", contradicted: "Gemini：情報源が反論しています", unclear: "Gemini：判断できません" },
    cloudFound: (sources) => `Gemini が情報源を ${sources} 件見つけました`,
    cloudNone: "Gemini は情報源を見つけられませんでした",
    cloudStances: (support, contradict) => `支持 ${support} 件、反論 ${contradict} 件`,
    failed: "確認を完了できませんでした",
    tag: { support: "支持", contradict: "反論" },
    likelyTag: { support: "支持の可能性", contradict: "反論の可能性" },
    moreResults: "その他の結果",
    unrelated: "無関係と思われる結果",
    searchedFor: "検索語",
    getTranslation: "翻訳をダウンロード",
    settings: "設定を開く",
    checked: { label: "確認中の内容", edit: "編集", submit: "この内容で確認", question: "何を確認しますか？" },
    mark: { progress: "クリックすると進み具合を表示します", covered: (publishers) => `${publishers} 媒体が報じています。クリックで詳細を表示`, disputed: "誤りまたはデマだとする媒体があります。クリックで詳細を表示", mixed: "否定している媒体が一部あります。クリックで詳細を表示", unclear: "判断できるだけの報道がありません。クリックで詳細を表示", failed: "確認を完了できませんでした。クリックで詳細を表示" },
    badge: { publishers: (count) => `${count} 媒体が報道`, denied: (denying, publishers) => `${publishers} 媒体中 ${denying} が否定`, sources: (count) => `情報源 ${count} 件`, none: "記事なし", opinion: "ほとんどが意見", unfiltered: "未選別", notSearched: "検索できませんでした", notFinished: "未完了" },
    close: "閉じる"
  },
  zh: {
    stage: { waiting: "正在排队，等前面的核查完成…", prepare: "正在准备核查…", news: "正在搜索 Google News…", filtering: "正在挑出相关报道…", labeling: "正在对照标题…", refining: "正在补充搜索…", cloud: "Gemini 正在用 Google 搜索核查…" },
    found: (articles, publishers) => `找到 ${articles} 篇相关报道，来自 ${publishers} 家媒体`,
    foundNote: "相关不等于证实，请打开对照。",
    unfiltered: (articles, publishers) => `Google News 返回 ${articles} 篇报道，来自 ${publishers} 家媒体`,
    unfilteredNote: {
      needsDownload: "筛选模型还在下载，这次没有筛选，可能有无关的内容。",
      downloadFailed: "筛选模型没有下载成功，这次没有筛选，可能有无关的内容。",
      filterDeleted: "筛选模型没有下载，这次没有筛选，可能有无关的内容。",
      failed: "这次没能筛选，可能有无关的内容。"
    },
    none: "没有找到明确讲这件事的报道",
    noneNote: "这不代表它是假的，也可能是太新、太小众，或者新闻里的说法不同。",
    opinion: "这段话主要是观点，无法核查",
    opinionNote: "观点没法用新闻证实。可以试试只选讲了具体事情的那一句。",
    newsDenied: "需要允许访问 Google News 才能搜索",
    newsDeniedNote: "请重新右键这段文字，然后选择“允许”。",
    newsFailed: "没能搜索 Google News",
    newsFailedNote: "请稍后再试一次。",
    covered: (publishers) => `有 ${publishers} 家媒体报道`,
    disputed: (denying, publishers) => `${publishers} 家媒体里有 ${denying} 家辟谣或否认`,
    stanceUnknown: "没有判断这些报道是支持还是反对。",
    translationPending: "这次只用原文搜索。下载翻译后，可以补上英文新闻。",
    verdict: { supported: "Gemini 判断：来源支持这个说法", contradicted: "Gemini 判断：来源反对这个说法", unclear: "Gemini 判断：还不能确定" },
    cloudFound: (sources) => `Gemini 找到 ${sources} 个来源`,
    cloudNone: "Gemini 没有找到相关来源",
    cloudStances: (support, contradict) => `${support} 个支持，${contradict} 个反对`,
    failed: "核查没有完成",
    tag: { support: "支持", contradict: "反对" },
    likelyTag: { support: "可能支持", contradict: "可能反对" },
    moreResults: "更多结果",
    unrelated: "可能无关",
    searchedFor: "搜索词",
    getTranslation: "下载翻译",
    settings: "打开设置",
    checked: { label: "正在核查", edit: "修改", submit: "核查这句", question: "要核查什么？" },
    mark: { progress: "点击查看进度", covered: (publishers) => `有 ${publishers} 家媒体报道。点击看详情`, disputed: "有媒体否认或辟谣。点击看详情", mixed: "多数媒体没有否认，但有少数否认。点击看详情", unclear: "报道不足，无法确认。点击看详情", failed: "核查没有完成。点击看详情" },
    badge: { publishers: (count) => `${count} 家媒体报道`, denied: (denying, publishers) => `${publishers} 家中 ${denying} 家否认`, sources: (count) => `${count} 个来源`, none: "没有找到报道", opinion: "主要是观点", unfiltered: "未筛选", notSearched: "搜索失败", notFinished: "没有完成" },
    close: "关闭"
  }
};

// Why the filter is missing, by its state in Settings.
const CAUSES = { failed: "downloadFailed", deleted: "filterDeleted" };

function describeLocal(result, copy, filterState) {
  const { related, publishers, filtered, labeled, reason, translationPending, opinion } = result.coverage;
  if (reason === "newsDenied" || reason === "newsFailed") return { title: copy[reason], notes: [copy[`${reason}Note`]] };
  const pending = translationPending ? copy.translationPending : "";
  const action = translationPending ? copy.getTranslation : "";
  if (related === 0 && opinion) return { title: copy.opinion, notes: [copy.opinionNote] };
  if (related === 0) return { title: copy.none, notes: [copy.noneNote, pending], action };
  if (filtered) {
    // What the colour of the mark stands for comes first.
    const outcome = outcomeOf(result);
    const denyingPublishers = denyingCount(result);
    if (denyingPublishers > 0) return { tone: outcome, title: copy.disputed(denyingPublishers, publishers), notes: [copy.found(related, publishers), pending], action };
    const title = outcome === "covered" ? copy.covered(publishers) : copy.found(related, publishers);
    return { tone: outcome, title, notes: [labeled ? copy.foundNote : copy.stanceUnknown, pending], action };
  }
  const cause = (reason === "needsDownload" && CAUSES[filterState]) || reason;
  return {
    title: copy.unfiltered(related, publishers),
    notes: [copy.unfilteredNote[cause], pending],
    action: action || (Object.values(CAUSES).includes(cause) ? copy.settings : "")
  };
}

function describeCloud({ verdict, summary }, items, copy) {
  if (items.length === 0) return { title: copy.cloudNone, notes: [summary] };
  const count = (stance) => items.filter((item) => item.stance === stance).length;
  const [support, contradict] = [count("support"), count("contradict")];
  const stances = support + contradict > 0 ? ` · ${copy.cloudStances(support, contradict)}` : "";
  return { tone: outcomeOf({ mode: "cloud", verdict, evidence: items }), title: copy.verdict[verdict], notes: [copy.cloudFound(items.length) + stances, summary] };
}

const toPoints = (score) => Math.round(score * 100);

// "generally reliable", or both when two communities disagree.
const describeRatings = (ratings, copy) => [...new Set(ratings.map(({ level }) => copy.sources.levels[level]))].join(" / ");

// The page's own website and the publishers found, each with who rated it.
function describeReputation({ score, own, others, confirmed, page, found }, copy) {
  const { sources } = copy;
  const state = sources.states[page.platform ? "platform" : page.failed ? "failed" : "unrated"];
  // Each rating has its own score here, which is not added to the others.
  const website = {
    heading: sources.page,
    notes: [own == null ? `${state.label}${sources.colon}${state.about}` : page.ratings.length > 1 ? sources.average : ""],
    reasons: page.ratings?.map(({ level, list }) => ({
      text: sources.rating(sources.editors[list.slice(0, 2)], sources.levels[level]),
      url: LISTS[list].page,
      value: toPoints(SITE_RATING_SCORES[level])
    }))
  };
  const rated = found.filter((publisher) => publisher.score != null).sort((left, right) => right.score - left.score);
  const unrated = found.filter((publisher) => publisher.score == null).map(({ name }) => name);
  const publishers = {
    heading: sources.found,
    notes: [
      others == null ? "" : confirmed ? sources.supporting : sources.unconfirmed,
      // Not when the publishers would only have raised the score.
      own != null && others != null && score !== own ? sources.split : "",
      unrated.length ? sources.unrated(unrated) : ""
    ],
    reasons: rated.map(({ name, ratings, score: value }) => ({
      text: sources.rating(name, describeRatings(ratings, copy)),
      url: LISTS[ratings[0].list].page,
      value: toPoints(value)
    }))
  };
  return {
    about: copy.about.source_reputation,
    ...(score == null ? { label: state.label } : { value: toPoints(score) }),
    groups: found.length ? [website, publishers] : [website]
  };
}

// How concrete the text is, with the facts that were searched for.
function describeDetail(facts, score, about, reasons, copy) {
  if (score == null) return copy.facts.unjudged;
  return { about, value: toPoints(score), reasons, quotes: facts?.length ? { heading: copy.facts.heading, texts: facts } : null };
}

// Examples for the reader. All of them were counted, so the order decides nothing.
const MAX_EXAMPLES = 10;
const someOf = (items = []) => (items.length > MAX_EXAMPLES ? [...items.slice(0, MAX_EXAMPLES), "…"] : items);

// The overall score and the three rules, each with the reasons it is made of.
function describeScores({ overall_score: overall, rule_scores: scores, score_details: details, rule_notes: notes, reputation, facts }, copy) {
  if (overall == null) return { insufficient: copy.insufficient };
  const describeRule = (id) => {
    if (id === "source_reputation") return describeReputation(reputation, copy);
    const about = notes?.[id] || copy.about[id];
    const reasons = (details[id] || [])
      // What the text lacks is worth knowing; for the news rules it is only noise.
      .filter(({ points }) => points !== 0 || id === "detail_richness")
      .map((reason) => ({ text: copy.reasons[reason.id](reason.count, someOf(reason.items)), points: reason.points }));
    if (id === "detail_richness") return describeDetail(facts, scores[id], about, reasons, copy);
    return { about, value: toPoints(scores[id]), reasons };
  };
  return {
    value: toPoints(overall),
    label: copy.overall,
    note: copy.overallNote,
    rules: Object.keys(OVERALL_WEIGHTS).map((id) => ({ id, name: copy.rules[id], ...describeRule(id) }))
  };
}

// What was looked up, for the user to correct. Not said for a short selection,
// which is checked as it stands and is still in view on the page.
function describeChecked({ checked }, input, runId, copy) {
  const text = checked || (input.edited ? input.selectionText : "");
  return text ? { ...copy.checked, text, runId } : null;
}

export function buildCardView(verification, outputLanguage, filterState = "") {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = CARD_COPY[language];
  const base = { language, closeLabel: copy.close };
  const { state, mode, stage, result, found = [], input, runId } = verification;
  const toItem = ({ title, url, byline, stance, ratings = [] }) => ({
    title,
    url: safeHref(url).replace(/^#$/, ""),
    byline: [byline, describeRatings(ratings, SCORE_COPY[language])].filter(Boolean).join(" · "),
    stance: stance in copy.tag ? stance : "",
    // Local labels come from a small model, so they are hedged.
    tag: (mode === "cloud" ? copy.tag : copy.likelyTag)[stance] || ""
  });
  if (state !== "done") {
    const title = copy.stage[mode === "cloud" && stage !== "waiting" ? "cloud" : stage] || copy.stage.prepare;
    return { ...base, loading: true, title, items: sortByStance(found).slice(0, MAX_ITEMS).map(toItem) };
  }
  if (result.failed) {
    return { ...base, title: copy.failed, notes: [result.summary], action: result.needs_settings ? copy.settings : "" };
  }

  const isUnrelated = (item) => item.stance === "irrelevant";
  const evidence = result.evidence.filter((item) => !isUnrelated(item));
  const related = sortByStance(evidence).map(toItem);
  const unrelated = result.evidence.filter(isUnrelated).map(toItem);

  const text = mode === "cloud" ? describeCloud(result, evidence, copy) : describeLocal(result, copy, filterState);
  const score = related.length > 0 ? describeScores(result, SCORE_COPY[language]) : null;
  // The first articles are already in view, so only the rest folds.
  const folded = related.slice(MAX_ITEMS);
  return {
    ...base,
    ...text,
    notes: text.notes.filter(Boolean),
    checked: describeChecked(result, input, runId, copy),
    items: related.slice(0, MAX_ITEMS),
    score,
    articles: {
      label: copy.moreResults,
      related: folded,
      // The filter can be wrong, so what it removed stays reachable.
      unrelated,
      unrelatedLabel: copy.unrelated,
      query: result.news_query ? `${copy.searchedFor}: ${result.news_query}` : ""
    }
  };
}

// The result in a few words, for the badge.
function describeBriefly({ mode, failed, evidence = [], coverage }, outcome, copy, denying) {
  if (failed) return copy.notFinished;
  if (outcome === "failed") return copy.notSearched;
  if (mode === "cloud") return evidence.length > 0 ? copy.sources(evidence.length) : copy.none;
  if (coverage.related === 0) return coverage.opinion ? copy.opinion : copy.none;
  if (!coverage.filtered) return copy.unfiltered;
  return denying > 0 ? copy.denied(denying, coverage.publishers) : copy.publishers(coverage.publishers);
}

// The colour, badge and tooltip of the marked text. The badge has a symbol that says the
// same as the colour, for those who cannot tell the colours apart, and the result in words.
export function buildMark(check, outputLanguage) {
  const mark = describeMark(check, outputLanguage);
  const { isAuto, state, result } = check;
  if (!isAuto) return mark;
  // Pale all the time, because nobody asked for it.
  if (state !== "done") return { ...mark, state: "waiting" };
  // A single denial may be about something else, so it is not shown in red.
  const isWorth = isWorthInterrupting(result);
  return {
    ...mark,
    ...(!isWorth && mark.state === "disputed" ? { state: "unclear", badge: "?" } : {}),
    // Those that deny it are what a reader should not miss; the rest shows its text on hover.
    isBrief: !isWorth || outcomeOf(result) === "covered"
  };
}

function describeMark({ state, stage, result }, outputLanguage) {
  const { mark: copy, badge: badgeCopy } = CARD_COPY[resolveOutputLanguage(outputLanguage)];
  if (state !== "done") return { state: stage === "waiting" ? "waiting" : "running", badge: "…", label: copy.progress };
  const outcome = outcomeOf(result);
  const text = describeBriefly(result, outcome, badgeCopy, result.coverage ? denyingCount(result) : 0);
  if (outcome !== "covered") return { state: outcome === "disputed" ? outcome : "unclear", badge: outcome === "disputed" ? "!" : "?", text, label: `${text}. ${copy[outcome]}` };
  const publishers = result.coverage?.publishers ?? result.evidence.length;
  return { state: outcome, badge: String(publishers), text, label: copy.covered(publishers) };
}
