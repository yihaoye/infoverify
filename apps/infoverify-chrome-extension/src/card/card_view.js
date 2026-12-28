// ---------- What the card next to the selected text says ----------
// Turns a check into plain data; card.js only draws it.
import { resolveOutputLanguage } from "../modules/language.js";
import { OVERALL_WEIGHTS, SITE_RATING_SCORES } from "../modules/weights.js";
import { LISTS } from "../modules/site_lists.js";
import { SCORE_COPY } from "./score_copy.js";
import { sortByStance } from "../modules/stance.js";
import { denyingCount, expiryOf, isOutdated, isWorthInterrupting, outcomeOf, supportingCount } from "../modules/outcome.js";
import { safeHref } from "../modules/utils.js";

const MAX_ITEMS = 3;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export const CARD_COPY = {
  en: {
    stage: { waiting: "Waiting for the earlier checks…", prepare: "Preparing the check…", news: "Searching Google News…", filtering: "Picking out the related articles…", labeling: "Comparing headlines with the text…", refining: "Looking for more articles…" },
    found: (articles, publishers) => `Found ${plural(articles, "related article", "related articles")} from ${plural(publishers, "publisher", "publishers")}`,
    unconfirmedNote: "No headline clearly says the same as the text. Compare the details: numbers, times, and who did what.",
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
    disputed: (denying, publishers) => `${denying} of ${plural(publishers, "publisher", "publishers")} den${denying === 1 ? "ies" : "y"} it or report${denying === 1 ? "s" : ""} the opposite`,
    stanceUnknown: "Whether these articles agree with the text was not checked.",
    translationPending: "Only the original wording was searched. Download the translation to add English news.",
    failed: "The check did not finish",
    tag: { support: "Likely supports", contradict: "Likely contradicts" },
    moreResults: "More results",
    unrelated: "Probably unrelated",
    searchedFor: "Searched for",
    getTranslation: "Download translation",
    settings: "Open Settings",
    wikipedia: { label: "What Wikipedia says", note: "The closest sentence found. Compare it yourself: anyone can edit Wikipedia, so it does not count towards the colour or the score." },
    checked: { label: "Checking", edit: "Edit", submit: "Check this instead", question: "What should be checked?" },
    mark: { outdated: (date) => `Checked on ${date}. There may be newer reports.`, part: (quote) => `Only this part was checked: “${quote}”`, progress: "Click to see the progress", covered: (publishers) => `Reported by ${publishers} publishers. Click for details.`, disputed: "Publishers deny this or report the opposite. Click for details.", mixed: "Most of the publishers found do not deny it, but some do. Click for details.", unconfirmed: "It is not known whether they say the same. Click to compare the details.", unclear: "Not enough reports to tell. Click for details.", failed: "The check did not finish. Click for details." },
    badge: { publishersOfPart: (count) => `${plural(count, "publisher", "publishers")} for part of this`, publishers: (count) => plural(count, "publisher", "publishers"), related: (count) => `Related reports: ${count}`, denied: (denying, publishers) => `Contradicted by ${denying} of ${publishers}`, none: "Nothing found", opinion: "Mostly opinion", unfiltered: "Not filtered", notSearched: "Search failed", notFinished: "Not finished" },
    close: "Close"
  },
  es: {
    stage: { waiting: "Esperando a las comprobaciones anteriores…", prepare: "Preparando la comprobación…", news: "Buscando en Google News…", filtering: "Seleccionando los artículos relacionados…", labeling: "Comparando los titulares con el texto…", refining: "Buscando más artículos…" },
    found: (articles, publishers) => `${plural(articles, "artículo relacionado", "artículos relacionados")} de ${plural(publishers, "medio", "medios")}`,
    unconfirmedNote: "Ningún titular dice claramente lo mismo que el texto. Compara los detalles: cifras, fechas y quién hizo qué.",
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
    disputed: (denying, publishers) => `${denying} de ${plural(publishers, "medio", "medios")} lo ${denying === 1 ? "desmiente" : "desmienten"} o ${denying === 1 ? "publica" : "publican"} lo contrario`,
    stanceUnknown: "No se comprobó si estos artículos coinciden con el texto.",
    translationPending: "Solo se buscó con el texto original. Descarga la traducción para añadir noticias en inglés.",
    failed: "La comprobación no terminó",
    tag: { support: "Quizá a favor", contradict: "Quizá en contra" },
    moreResults: "Más resultados",
    unrelated: "Probablemente no relacionados",
    searchedFor: "Búsqueda",
    getTranslation: "Descargar traducción",
    settings: "Abrir ajustes",
    wikipedia: { label: "Qué dice Wikipedia", note: "La frase más parecida que se encontró, en inglés. Compárala: cualquiera puede editar Wikipedia, así que no cuenta para el color ni la puntuación." },
    checked: { label: "Comprobando", edit: "Editar", submit: "Comprobar esto", question: "¿Qué se debe comprobar?" },
    mark: { outdated: (date) => `Comprobado el ${date}. Puede haber noticias más recientes.`, part: (quote) => `Solo se comprobó esta parte: «${quote}»`, progress: "Haz clic para ver el progreso", covered: (publishers) => `Publicado por ${publishers} medios. Haz clic para ver los detalles.`, disputed: "Hay medios que lo desmienten o publican lo contrario. Haz clic para ver los detalles.", mixed: "La mayoría de los medios encontrados no lo desmiente, pero alguno sí. Haz clic para ver los detalles.", unconfirmed: "No se sabe si dicen lo mismo. Haz clic para comparar los detalles.", unclear: "No hay suficientes noticias para saberlo. Haz clic para ver los detalles.", failed: "La comprobación no terminó. Haz clic para ver los detalles." },
    badge: { publishersOfPart: (count) => `${plural(count, "medio", "medios")} sobre una parte`, publishers: (count) => plural(count, "medio", "medios"), related: (count) => `Noticias relacionadas: ${count}`, denied: (denying, publishers) => `${denying} de ${publishers} ${denying === 1 ? "dice" : "dicen"} lo contrario`, none: "Sin resultados", opinion: "Sobre todo opinión", unfiltered: "Sin filtrar", notSearched: "Falló la búsqueda", notFinished: "No terminó" },
    close: "Cerrar"
  },
  ja: {
    stage: { waiting: "前の確認が終わるのを待っています…", prepare: "確認の準備をしています…", news: "Google News を検索しています…", filtering: "関連する記事を選んでいます…", labeling: "見出しと比較しています…", refining: "さらに記事を探しています…" },
    found: (articles, publishers) => `関連記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    unconfirmedNote: "同じ内容だとはっきり言える見出しはありません。数字、時期、誰が何をしたかを比べてください。",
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
    disputed: (denying, publishers) => `${publishers} 媒体のうち ${denying} 媒体が、否定または反対の内容を報じています`,
    stanceUnknown: "これらの記事が内容と一致しているかは確認していません。",
    translationPending: "原文だけで検索しました。翻訳をダウンロードすると、英語のニュースも検索します。",
    failed: "確認を完了できませんでした",
    tag: { support: "支持の可能性", contradict: "反論の可能性" },
    moreResults: "その他の結果",
    unrelated: "無関係と思われる結果",
    searchedFor: "検索語",
    getTranslation: "翻訳をダウンロード",
    settings: "設定を開く",
    wikipedia: { label: "ウィキペディアの記述", note: "英語版で最も近かった文です。内容を比べてください。誰でも編集できるため、色や評価には含めません。" },
    checked: { label: "確認中の内容", edit: "編集", submit: "この内容で確認", question: "何を確認しますか？" },
    mark: { outdated: (date) => `${date} に確認。その後の報道があるかもしれません。`, part: (quote) => `確認したのはこの部分だけです：「${quote}」`, progress: "クリックすると進み具合を表示します", covered: (publishers) => `${publishers} 媒体が報じています。クリックで詳細を表示`, disputed: "否定する媒体や、反対の内容を報じる媒体があります。クリックで詳細を表示", mixed: "否定している媒体が一部あります。クリックで詳細を表示", unconfirmed: "同じ内容かどうかはわかりません。クリックして詳細を比べてください", unclear: "判断できるだけの報道がありません。クリックで詳細を表示", failed: "確認を完了できませんでした。クリックで詳細を表示" },
    badge: { publishersOfPart: (count) => `一部を ${count} 媒体が報道`, publishers: (count) => `${count} 媒体が報道`, related: (count) => `関連報道 ${count} 媒体`, denied: (denying, publishers) => `${publishers} 媒体中 ${denying} が否定`, none: "記事なし", opinion: "ほとんどが意見", unfiltered: "未選別", notSearched: "検索できませんでした", notFinished: "未完了" },
    close: "閉じる"
  },
  zh: {
    stage: { waiting: "正在排队，等前面的核查完成…", prepare: "正在准备核查…", news: "正在搜索 Google News…", filtering: "正在挑出相关报道…", labeling: "正在对照标题…", refining: "正在补充搜索…" },
    found: (articles, publishers) => `找到 ${articles} 篇相关报道，来自 ${publishers} 家媒体`,
    unconfirmedNote: "没有标题明确说了同样的事。请对照细节：数字、时间、谁做了什么。",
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
    disputed: (denying, publishers) => `${publishers} 家媒体里有 ${denying} 家否认、辟谣，或报道相反`,
    stanceUnknown: "没有判断这些报道是支持还是反对。",
    translationPending: "这次只用原文搜索。下载翻译后，可以补上英文新闻。",
    failed: "核查没有完成",
    tag: { support: "可能支持", contradict: "可能反对" },
    moreResults: "更多结果",
    unrelated: "可能无关",
    searchedFor: "搜索词",
    getTranslation: "下载翻译",
    settings: "打开设置",
    wikipedia: { label: "维基百科怎么说", note: "英文维基百科里最接近的一句，请自己对照。它谁都能编辑，所以不影响颜色和评分。" },
    checked: { label: "正在核查", edit: "修改", submit: "核查这句", question: "要核查什么？" },
    mark: { outdated: (date) => `这是 ${date} 的结果，之后可能有新的报道。`, part: (quote) => `只核查了这一部分：“${quote}”`, progress: "点击查看进度", covered: (publishers) => `有 ${publishers} 家媒体报道。点击看详情`, disputed: "有媒体否认、辟谣，或报道相反。点击看详情", mixed: "多数媒体没有否认，但有少数否认。点击看详情", unconfirmed: "不能确定说的是不是一样。点击对照细节", unclear: "报道不足，无法确认。点击看详情", failed: "核查没有完成。点击看详情" },
    badge: { publishersOfPart: (count) => `${count} 家媒体报道了其中一部分`, publishers: (count) => `${count} 家媒体报道`, related: (count) => `${count} 家报道了相关的事`, denied: (denying, publishers) => `${publishers} 家中 ${denying} 家说法相反`, none: "没有找到报道", opinion: "主要是观点", unfiltered: "未筛选", notSearched: "搜索失败", notFinished: "没有完成" },
    close: "关闭"
  }
};

// Why the filter is missing, by its state in Settings.
const CAUSES = { failed: "downloadFailed", deleted: "filterDeleted" };

function describeResult(result, copy, filterState) {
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
    return { tone: outcome, title, notes: [!labeled ? copy.stanceUnknown : supportingCount(result) === 0 ? copy.unconfirmedNote : copy.foundNote, pending], action };
  }
  const cause = (reason === "needsDownload" && CAUSES[filterState]) || reason;
  return {
    title: copy.unfiltered(related, publishers),
    notes: [copy.unfilteredNote[cause], pending],
    action: action || (Object.values(CAUSES).includes(cause) ? copy.settings : "")
  };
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
function describeScores({ overall_score: overall, rule_scores: scores, score_details: details, reputation, facts }, copy) {
  if (overall == null) return { insufficient: copy.insufficient };
  const describeRule = (id) => {
    if (id === "source_reputation") return describeReputation(reputation, copy);
    const about = copy.about[id];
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
const checkedText = ({ checked }, input) => checked || (input?.edited ? input.selectionText : "");

function describeChecked(result, input, runId, copy) {
  const text = checkedText(result, input);
  return text ? { ...copy.checked, text, runId } : null;
}

// Checks saved by earlier versions, and automatic ones, have none.
const describeWikipedia = ({ wikipedia }, copy) => (wikipedia ? { ...copy.wikipedia, ...wikipedia, url: safeHref(wikipedia.url) } : null);

export function buildCardView(verification, outputLanguage, filterState = "") {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = CARD_COPY[language];
  const base = { language, closeLabel: copy.close };
  const { state, stage, result, found = [], input, runId } = verification;
  const toItem = ({ title, url, byline, stance, ratings = [] }) => ({
    title,
    url: safeHref(url).replace(/^#$/, ""),
    byline: [byline, describeRatings(ratings, SCORE_COPY[language])].filter(Boolean).join(" · "),
    stance: stance in copy.tag ? stance : "",
    // The labels come from a small model, so they are hedged.
    tag: copy.tag[stance] || ""
  });
  if (state !== "done") {
    const title = copy.stage[stage] || copy.stage.prepare;
    return { ...base, loading: true, title, items: sortByStance(found).slice(0, MAX_ITEMS).map(toItem) };
  }
  if (result.failed) {
    return { ...base, title: copy.failed, notes: [result.summary] };
  }

  const isUnrelated = (item) => item.stance === "irrelevant";
  const evidence = result.evidence.filter((item) => !isUnrelated(item));
  const related = sortByStance(evidence).map(toItem);
  const unrelated = result.evidence.filter(isUnrelated).map(toItem);

  const text = describeResult(result, copy, filterState);
  const score = related.length > 0 ? describeScores(result, SCORE_COPY[language]) : null;
  // The first articles are already in view, so only the rest folds.
  const folded = related.slice(MAX_ITEMS);
  return {
    ...base,
    ...text,
    notes: text.notes.filter(Boolean),
    checked: describeChecked(result, input, runId, copy),
    items: related.slice(0, MAX_ITEMS),
    wikipedia: describeWikipedia(result, copy),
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
function describeBriefly({ failed, coverage }, outcome, copy, denying, isPart) {
  if (failed) return copy.notFinished;
  if (outcome === "failed") return copy.notSearched;
  if (coverage.related === 0) return coverage.opinion ? copy.opinion : copy.none;
  if (!coverage.filtered) return copy.unfiltered;
  if (denying > 0) return copy.denied(denying, coverage.publishers);
  if (outcome !== "covered") return copy.related(coverage.publishers);
  return (isPart ? copy.publishersOfPart : copy.publishers)(coverage.publishers);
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
  const expiresAt = expiryOf(check);
  return {
    ...mark,
    // One that failed is shown until the page is left. It is not used again.
    ...(expiresAt > check.startedAt ? { expiresAt } : {}),
    ...(!isWorth && mark.state === "disputed" ? { state: "unclear", badge: "?" } : {}),
    // Those that deny it are what a reader should not miss; the rest shows its text on hover.
    isBrief: !isWorth || outcomeOf(result) === "covered"
  };
}

// The words of the marked text that the result stands for; null for all of them, empty when
// they are not known. The marked text stays the one that was selected, also when the user
// had another one checked in its place.
function excerptsOf(result, input) {
  if (!checkedText(result, input)) return null;
  return result.excerpts ?? (input?.edited ? [input.selectionText] : []);
}

function describeMark(check, outputLanguage) {
  const { state, stage, result, input, startedAt } = check;
  const language = resolveOutputLanguage(outputLanguage);
  const { mark: copy, badge: badgeCopy } = CARD_COPY[language];
  if (state !== "done") return { state: stage === "waiting" ? "waiting" : "running", badge: "…", label: copy.progress };
  const outcome = outcomeOf(result);
  const excerpts = result.failed ? null : excerptsOf(result, input);
  const publishers = result.coverage?.publishers;
  const text = describeBriefly(result, outcome, badgeCopy, result.coverage ? denyingCount(result) : 0, excerpts != null);
  const isCovered = outcome === "covered";
  const about = isCovered ? copy.covered(publishers) : `${text}. ${copy[outcome]}`;
  return {
    state: ["covered", "disputed"].includes(outcome) ? outcome : "unclear",
    badge: isCovered ? String(publishers) : outcome === "disputed" ? "!" : "?",
    text,
    label: [
      excerpts && copy.part(checkedText(result, input)),
      about,
      !result.failed && isOutdated(check) && copy.outdated(new Date(startedAt).toLocaleDateString(language, { dateStyle: "medium" }))
    ].filter(Boolean).join("\n"),
    excerpts
  };
}
