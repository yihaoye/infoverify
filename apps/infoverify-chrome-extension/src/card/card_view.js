// ---------- What the card next to the selected text says ----------
// Turns a check into plain data; card.js only draws it.
import { resolveOutputLanguage } from "../modules/language.js";
import { COVERED, OVERALL_WEIGHTS, SITE_RATING_SCORES } from "../modules/weights.js";
import { LISTS } from "../modules/site_lists.js";
import { SCORE_COPY } from "./score_copy.js";
import { sortByStance } from "../modules/stance.js";
import { denyingCount, expiryOf, isOutdated, isWorthInterrupting, outcomeOf, supportingCount } from "../modules/outcome.js";
import { safeHref } from "../modules/utils.js";

// Shown while the check goes on.
const MAX_FOUND = 3;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export const CARD_COPY = {
  en: {
    stage: { waiting: "Waiting for the earlier checks…", prepare: "Preparing the check…", news: "Searching Google News…", filtering: "Picking out the related articles…", labeling: "Comparing headlines with the text…", refining: "Looking for more articles…" },
    found: (articles, publishers) => `Found ${plural(articles, "related article", "related articles")} from ${plural(publishers, "source", "sources")}`,
    unconfirmedNote: "No headline clearly says the same as the text. Compare the details: numbers, times, and who did what.",
    foundNote: "Related does not mean confirmed. Open them and compare.",
    unfiltered: (articles, publishers) => `Google News returned ${plural(articles, "article", "articles")} from ${plural(publishers, "publisher", "publishers")}`,
    unfilteredNote: {
      needsDownload: "Not filtered yet: the model is still downloading. Some may be about something else. This is checked again by itself when it is ready.",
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
    incomplete: "Google News did not answer every search, so reports may be missing. Please try again in a few minutes.",
    inWikipedia: "Wikipedia says the same",
    covered: (publishers) => `Reported by ${plural(publishers, "source", "sources")}`,
    disputed: (denying, publishers) => `${denying} of ${plural(publishers, "source", "sources")} den${denying === 1 ? "ies" : "y"} it or report${denying === 1 ? "s" : ""} the opposite`,
    stanceUnknown: "Whether these articles agree with the text was not checked.",
    translationPending: "Download the translation first: text in other languages is checked in English.",
    untranslated: "This text could not be translated into English",
    translationMissing: "Chrome has no translation for it on this device.",
    failed: "The check did not finish",
    tag: { support: "Likely supports", contradict: "Likely contradicts" },
    unrelated: "Probably unrelated",
    searchedFor: "Searched for",
    getTranslation: "Download translation",
    settings: "Open Settings",
    tryAgain: "Try again",
    preview: { details: "Details", ignore: "Ignore" },
    checked: { label: "Checking", edit: "Edit", submit: "Check this instead", question: "What should be checked?" },
    mark: { outdated: (date) => `Checked on ${date}. There may be newer reports.`, part: (quote) => `Only this part was checked: “${quote}”`, progress: "Click to see the progress", covered: "Click for details.", disputed: "Sources deny this or report the opposite. Click for details.", mixed: "Most of the sources found do not deny it, but some do. Click for details.", unconfirmed: "It is not known whether they say the same. Click to compare the details.", unclear: "Not enough reports to tell. Click for details.", failed: "The check did not finish. Click for details." },
    brief: { related: (count) => `Related reports: ${count}`, denied: (denying, publishers) => `Contradicted by ${denying} of ${publishers}`, none: "Nothing found", opinion: "Mostly opinion", unfiltered: "Not filtered", notTranslated: "Not translated", notSearched: "Search failed", notFinished: "Not finished" },
    close: "Close"
  },
  es: {
    stage: { waiting: "Esperando a las comprobaciones anteriores…", prepare: "Preparando la comprobación…", news: "Buscando en Google News…", filtering: "Seleccionando los artículos relacionados…", labeling: "Comparando los titulares con el texto…", refining: "Buscando más artículos…" },
    found: (articles, publishers) => `${plural(articles, "artículo relacionado", "artículos relacionados")} de ${plural(publishers, "fuente", "fuentes")}`,
    unconfirmedNote: "Ningún titular dice claramente lo mismo que el texto. Compara los detalles: cifras, fechas y quién hizo qué.",
    foundNote: "Relacionado no significa confirmado. Ábrelos y compáralos.",
    unfiltered: (articles, publishers) => `Google News devolvió ${plural(articles, "artículo", "artículos")} de ${plural(publishers, "medio", "medios")}`,
    unfilteredNote: {
      needsDownload: "Aún sin filtrar: el modelo todavía se está descargando. Algunos pueden tratar de otra cosa. Se comprobará otra vez automáticamente cuando esté listo.",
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
    incomplete: "Google News no respondió a todas las búsquedas, así que pueden faltar noticias. Vuelve a intentarlo en unos minutos.",
    inWikipedia: "Wikipedia dice lo mismo",
    covered: (publishers) => `Publicado por ${plural(publishers, "fuente", "fuentes")}`,
    disputed: (denying, publishers) => `${denying} de ${plural(publishers, "fuente", "fuentes")} lo ${denying === 1 ? "desmiente" : "desmienten"} o ${denying === 1 ? "publica" : "publican"} lo contrario`,
    stanceUnknown: "No se comprobó si estos artículos coinciden con el texto.",
    translationPending: "Descarga primero la traducción: los textos en otros idiomas se comprueban en inglés.",
    untranslated: "No se pudo traducir este texto al inglés",
    translationMissing: "Chrome no tiene traducción para este idioma en este dispositivo.",
    failed: "La comprobación no terminó",
    tag: { support: "Quizá a favor", contradict: "Quizá en contra" },
    unrelated: "Probablemente no relacionados",
    searchedFor: "Búsqueda",
    getTranslation: "Descargar traducción",
    settings: "Abrir ajustes",
    tryAgain: "Reintentar",
    preview: { details: "Detalles", ignore: "Ignorar" },
    checked: { label: "Comprobando", edit: "Editar", submit: "Comprobar esto", question: "¿Qué se debe comprobar?" },
    mark: { outdated: (date) => `Comprobado el ${date}. Puede haber noticias más recientes.`, part: (quote) => `Solo se comprobó esta parte: «${quote}»`, progress: "Haz clic para ver el progreso", covered: "Haz clic para ver los detalles.", disputed: "Hay fuentes que lo desmienten o publican lo contrario. Haz clic para ver los detalles.", mixed: "La mayoría de las fuentes encontradas no lo desmiente, pero alguna sí. Haz clic para ver los detalles.", unconfirmed: "No se sabe si dicen lo mismo. Haz clic para comparar los detalles.", unclear: "No hay suficientes noticias para saberlo. Haz clic para ver los detalles.", failed: "La comprobación no terminó. Haz clic para ver los detalles." },
    brief: { related: (count) => `Noticias relacionadas: ${count}`, denied: (denying, publishers) => `${denying} de ${publishers} ${denying === 1 ? "dice" : "dicen"} lo contrario`, none: "Sin resultados", opinion: "Sobre todo opinión", unfiltered: "Sin filtrar", notTranslated: "Sin traducir", notSearched: "Falló la búsqueda", notFinished: "No terminó" },
    close: "Cerrar"
  },
  ja: {
    stage: { waiting: "前の確認が終わるのを待っています…", prepare: "確認の準備をしています…", news: "Google News を検索しています…", filtering: "関連する記事を選んでいます…", labeling: "見出しと比較しています…", refining: "さらに記事を探しています…" },
    found: (articles, publishers) => `関連記事が ${articles} 件（${publishers} 情報源）見つかりました`,
    unconfirmedNote: "同じ内容だとはっきり言える見出しはありません。数字、時期、誰が何をしたかを比べてください。",
    foundNote: "関連があっても、正しいとは限りません。記事を開いて比べてください。",
    unfiltered: (articles, publishers) => `Google News で記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    unfilteredNote: {
      needsDownload: "モデルをダウンロード中のため、まだ選別していません。別の話題が含まれる場合があります。準備ができると自動でもう一度確認します。",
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
    incomplete: "Google News が一部の検索に応答しなかったため、見つかっていない記事があるかもしれません。数分後にもう一度お試しください。",
    inWikipedia: "ウィキペディアに同じ内容があります",
    covered: (publishers) => `${publishers} の情報源が報じています`,
    disputed: (denying, publishers) => `${publishers} の情報源のうち ${denying} が、否定または反対の内容を報じています`,
    stanceUnknown: "これらの記事が内容と一致しているかは確認していません。",
    translationPending: "先に翻訳をダウンロードしてください。英語以外の文章は英語に訳してから確認します。",
    untranslated: "この文章を英語に翻訳できませんでした",
    translationMissing: "この端末の Chrome では、この言語を翻訳できません。",
    failed: "確認を完了できませんでした",
    tag: { support: "支持の可能性", contradict: "反論の可能性" },
    unrelated: "無関係と思われる結果",
    searchedFor: "検索語",
    getTranslation: "翻訳をダウンロード",
    settings: "設定を開く",
    tryAgain: "再試行",
    preview: { details: "詳細", ignore: "無視" },
    checked: { label: "確認中の内容", edit: "編集", submit: "この内容で確認", question: "何を確認しますか？" },
    mark: { outdated: (date) => `${date} に確認。その後の報道があるかもしれません。`, part: (quote) => `確認したのはこの部分だけです：「${quote}」`, progress: "クリックすると進み具合を表示します", covered: "クリックで詳細を表示", disputed: "否定する情報源や、反対の内容を伝える情報源があります。クリックで詳細を表示", mixed: "否定している情報源が一部あります。クリックで詳細を表示", unconfirmed: "同じ内容かどうかはわかりません。クリックして詳細を比べてください", unclear: "判断できるだけの報道がありません。クリックで詳細を表示", failed: "確認を完了できませんでした。クリックで詳細を表示" },
    brief: { related: (count) => `関連する情報源 ${count}`, denied: (denying, publishers) => `${publishers} の情報源中 ${denying} が否定`, none: "記事なし", opinion: "ほとんどが意見", unfiltered: "未選別", notTranslated: "未翻訳", notSearched: "検索できませんでした", notFinished: "未完了" },
    close: "閉じる"
  },
  zh: {
    stage: { waiting: "正在排队，等前面的核查完成…", prepare: "正在准备核查…", news: "正在搜索 Google News…", filtering: "正在挑出相关报道…", labeling: "正在对照标题…", refining: "正在补充搜索…" },
    found: (articles, publishers) => `找到 ${articles} 篇相关报道，来自 ${publishers} 个来源`,
    unconfirmedNote: "没有标题明确说了同样的事。请对照细节：数字、时间、谁做了什么。",
    foundNote: "相关不等于证实，请打开对照。",
    unfiltered: (articles, publishers) => `Google News 返回 ${articles} 篇报道，来自 ${publishers} 家媒体`,
    unfilteredNote: {
      needsDownload: "模型还在下载，这次没有筛选，可能有无关的内容。下载完会自动再查一次。",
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
    incomplete: "Google News 没有回应全部搜索，可能漏掉了报道。请过几分钟再试一次。",
    inWikipedia: "维基百科里有同样的说法",
    covered: (publishers) => `有 ${publishers} 个来源报道`,
    disputed: (denying, publishers) => `${publishers} 个来源里有 ${denying} 个否认、辟谣，或报道相反`,
    stanceUnknown: "没有判断这些报道是支持还是反对。",
    translationPending: "请先下载翻译：其他语言的文字要先译成英文再核查。",
    untranslated: "没能把这段文字译成英文",
    translationMissing: "这台设备上的 Chrome 不能翻译这种语言。",
    failed: "核查没有完成",
    tag: { support: "可能支持", contradict: "可能反对" },
    unrelated: "可能无关",
    searchedFor: "搜索词",
    getTranslation: "下载翻译",
    settings: "打开设置",
    tryAgain: "再试一次",
    preview: { details: "详情", ignore: "忽略" },
    checked: { label: "正在核查", edit: "修改", submit: "核查这句", question: "要核查什么？" },
    mark: { outdated: (date) => `这是 ${date} 的结果，之后可能有新的报道。`, part: (quote) => `只核查了这一部分：“${quote}”`, progress: "点击查看进度", covered: "点击看详情", disputed: "有来源否认、辟谣，或报道相反。点击看详情", mixed: "多数来源没有否认，但有少数否认。点击看详情", unconfirmed: "不能确定说的是不是一样。点击对照细节", unclear: "报道不足，无法确认。点击看详情", failed: "核查没有完成。点击看详情" },
    brief: { related: (count) => `${count} 个来源讲了相关的事`, denied: (denying, publishers) => `${publishers} 个来源中 ${denying} 个说法相反`, none: "没有找到报道", opinion: "主要是观点", unfiltered: "未筛选", notTranslated: "没能翻译", notSearched: "搜索失败", notFinished: "没有完成" },
    close: "关闭"
  }
};

// Why the filter is missing, by its state in Settings.
const CAUSES = { failed: "downloadFailed", deleted: "filterDeleted" };

// Why it is green.
const describeCovered = ({ inWikipedia, publishers }, copy) => (inWikipedia && publishers < COVERED.minPublishers ? copy.inWikipedia : copy.covered(publishers));

// What the button of the card does.
const openSettings = (label) => ({ label, type: "OPEN_SETTINGS" });
const checkAgain = (copy) => ({ label: copy.tryAgain, type: "CHECK_AGAIN" });

function describeResult(result, copy, filterState) {
  const { related, publishers, filtered, labeled, reason, translationPending, opinion } = result.coverage;
  if (reason === "untranslated") {
    return { title: copy.untranslated, notes: [translationPending ? copy.translationPending : copy.translationMissing], action: translationPending ? openSettings(copy.getTranslation) : null };
  }
  if (reason === "newsDenied") return { title: copy.newsDenied, notes: [copy.newsDeniedNote] };
  if (reason === "newsFailed") return { title: copy.newsFailed, notes: [copy.newsFailedNote], action: checkAgain(copy) };
  if (related === 0 && opinion) return { title: copy.opinion, notes: [copy.opinionNote] };
  if (related === 0) return { title: copy.none, notes: [copy.noneNote] };
  if (filtered) {
    // What the colour of the mark stands for comes first.
    const outcome = outcomeOf(result);
    const denyingPublishers = denyingCount(result);
    if (denyingPublishers > 0) return { tone: outcome, title: copy.disputed(denyingPublishers, publishers), notes: [] };
    const title = outcome === "covered" ? describeCovered(result.coverage, copy) : copy.found(related, publishers);
    return { tone: outcome, title, notes: [!labeled ? copy.stanceUnknown : supportingCount(result) === 0 ? copy.unconfirmedNote : copy.foundNote] };
  }
  const cause = (reason === "needsDownload" && CAUSES[filterState]) || reason;
  return {
    title: copy.unfiltered(related, publishers),
    notes: [copy.unfilteredNote[cause]],
    action: Object.values(CAUSES).includes(cause) ? openSettings(copy.settings) : null
  };
}

// Some searches failed, others found something.
const isIncomplete = (result) => Boolean(result.coverage?.incomplete) && outcomeOf(result) !== "failed";

export const toPoints = (score) => Math.round(score * 100);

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
  if (overall == null) return { label: copy.insufficient };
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

export function buildCardView(verification, outputLanguage, filterState = "") {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = CARD_COPY[language];
  const base = { language, closeLabel: copy.close };
  const { state, stage, result, found = [], input, runId } = verification;
  const toItem = ({ title, url, byline = "", stance }) => ({
    title,
    url: safeHref(url).replace(/^#$/, ""),
    byline,
    stance: stance in copy.tag ? stance : "",
    // The labels come from a small model, so they are hedged.
    tag: copy.tag[stance] || ""
  });
  if (state !== "done") {
    const title = copy.stage[stage] || copy.stage.prepare;
    return { ...base, loading: true, title, items: sortByStance(found).slice(0, MAX_FOUND).map(toItem) };
  }
  if (result.failed) {
    return { ...base, title: copy.failed, notes: [result.summary], action: checkAgain(copy) };
  }

  const isUnrelated = (item) => item.stance === "irrelevant";
  const evidence = result.evidence.filter((item) => !isUnrelated(item));
  const related = sortByStance(evidence).map(toItem);
  const unrelated = result.evidence.filter(isUnrelated).map(toItem);

  const text = describeResult(result, copy, filterState);
  return {
    ...base,
    ...text,
    notes: [...text.notes, isIncomplete(result) && copy.incomplete].filter(Boolean),
    action: text.action ?? (isIncomplete(result) ? checkAgain(copy) : null),
    checked: describeChecked(result, input, runId, copy),
    score: related.length > 0 && result.coverage.filtered ? describeScores(result, SCORE_COPY[language]) : null,
    articles: {
      related,
      // The filter can be wrong, so what it removed stays reachable.
      unrelated,
      unrelatedLabel: copy.unrelated,
      query: result.news_query ? `${copy.searchedFor}: ${result.news_query}` : ""
    }
  };
}

// The words of the marked text that the result stands for; null for all of them, empty when
// they are not known. The marked text stays the one that was selected, also when the user
// had another one checked in its place.
function excerptsOf(result, input) {
  if (!checkedText(result, input)) return null;
  return result.excerpts ?? (input?.edited ? [input.selectionText] : []);
}

// The result in a few words. Not for green, which has a sentence of its own.
function describeBriefly({ failed, coverage }, outcome, copy, denying) {
  if (failed) return copy.notFinished;
  if (outcome === "failed") return coverage.reason === "untranslated" ? copy.notTranslated : copy.notSearched;
  if (coverage.related === 0) return coverage.opinion ? copy.opinion : copy.none;
  if (!coverage.filtered) return copy.unfiltered;
  return denying > 0 ? copy.denied(denying, coverage.publishers) : copy.related(coverage.publishers);
}

function describeScore(overall, copy) {
  return overall == null ? "" : `${copy.overall} ${toPoints(overall)}/100\n${copy.overallNote}`;
}

// What is shown while the pointer is on the marked text: the result in a sentence and the
// headline that says most about it.
function describePreview(result, tone, warning, copy) {
  const { title, notes } = result.failed ? { title: copy.failed, notes: [] } : describeResult(result, copy, "");
  const [item] = result.failed ? [] : sortByStance(result.evidence.filter(({ stance }) => stance !== "irrelevant"));
  return {
    ...copy.preview,
    tone,
    title,
    item: item ? { title: item.title, byline: item.byline || "", stance: item.stance in copy.tag ? item.stance : "", tag: copy.tag[item.stance] || "" } : null,
    note: warning || (item ? "" : notes[0] || "")
  };
}

// The colour, badge and description of the marked text. The badge has the overall score, or "?"
// without one. Red has "!" as well, for those who cannot tell the colours apart.
export function buildMark(check, outputLanguage) {
  const { isAuto, state, stage, result, input, startedAt } = check;
  const language = resolveOutputLanguage(outputLanguage);
  const card = CARD_COPY[language];
  const { mark: copy, brief } = card;
  // An automatic one is pale all the time, because nobody asked for it.
  if (state !== "done") return { state: isAuto || stage === "waiting" ? "waiting" : "running", badge: "…", label: copy.progress, preview: { ...card.preview, isLoading: true, title: card.stage[stage] || card.stage.prepare } };
  const outcome = outcomeOf(result);
  const { coverage, overall_score: overall } = result;
  // A single denial may be about something else, so an automatic check does not show it in red.
  const isShown = outcome === "covered" || (outcome === "disputed" && (!isAuto || isWorthInterrupting(result)));
  const score = overall == null ? "" : String(toPoints(overall));
  const excerpts = result.failed ? null : excerptsOf(result, input);
  const expiresAt = expiryOf(check);
  // Not for one that never counted.
  const outdated = expiresAt > startedAt && isOutdated(check) && copy.outdated(new Date(startedAt).toLocaleDateString(language, { dateStyle: "medium" }));
  const incomplete = isIncomplete(result) && card.incomplete;
  const tone = isShown ? outcome : "unclear";
  return {
    state: tone,
    preview: describePreview(result, tone, incomplete || outdated, card),
    badge: isShown && outcome === "disputed" ? `!${score && ` ${score}`}` : score || "?",
    label: [
      excerpts && copy.part(checkedText(result, input)),
      `${outcome === "covered" ? describeCovered(coverage, card) : describeBriefly(result, outcome, brief, coverage ? denyingCount(result) : 0)}. ${copy[outcome]}`,
      describeScore(overall, SCORE_COPY[language]),
      incomplete,
      outdated
    ].filter(Boolean).join("\n"),
    excerpts,
    // One that failed is shown until the page is left. It is not used again.
    ...(isAuto && expiresAt > startedAt ? { expiresAt } : {})
  };
}
