// ---------- What the card next to the selected text says ----------
// Turns a check into plain data; card.js only draws it.
import { resolveOutputLanguage } from "../panel/modules/language.js";
import { localCopy } from "../panel/modules/local_copy.js";
import { OVERALL_WEIGHTS } from "../panel/modules/weights.js";
import { SCORE_COPY } from "./score_copy.js";
import { sortByStance } from "../panel/modules/stance.js";
import { safeHref } from "../panel/modules/utils.js";

const MAX_ITEMS = 3;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const CARD_COPY = {
  en: {
    stage: { prepare: "Preparing the check…", news: "Searching Google News…", filtering: "Picking out the related articles…", labeling: "Comparing headlines with the text…", cloud: "Asking Gemini with Google Search…" },
    found: (articles, publishers) => `Found ${plural(articles, "related article", "related articles")} from ${plural(publishers, "publisher", "publishers")}`,
    foundNote: "Related does not mean confirmed. Open them and compare.",
    unfiltered: (articles, publishers) => `Google News returned ${plural(articles, "article", "articles")} from ${plural(publishers, "publisher", "publishers")}`,
    unfilteredNote: {
      needsDownload: "Not filtered yet, so some may be about something else. A one-time model download fixes that.",
      failed: "The filter could not run this time, so some may be about something else."
    },
    none: "No article clearly about this was found",
    noneNote: "That does not make it false. It may be too new, too local, or worded differently.",
    newsDenied: "Google News access is needed to search",
    newsDeniedNote: "Right-click the text again and choose Allow.",
    newsFailed: "Google News could not be searched",
    newsFailedNote: "Please try again in a moment.",
    translationPending: "Only the original wording was searched. Open the side panel and click ⟳ to add English news.",
    cloudFound: (sources) => `Gemini found ${plural(sources, "source", "sources")}`,
    cloudNone: "Gemini found no sources for this",
    cloudStances: (support, contradict) => `${support} support, ${contradict} contradict`,
    failed: "The check did not finish",
    tag: { support: "Supports", contradict: "Contradicts" },
    likelyTag: { support: "Likely supports", contradict: "Likely contradicts" },
    viewAll: "View all",
    download: "Get the filter",
    settings: "Open Settings",
    close: "Close"
  },
  es: {
    stage: { prepare: "Preparando la comprobación…", news: "Buscando en Google News…", filtering: "Seleccionando los artículos relacionados…", labeling: "Comparando los titulares con el texto…", cloud: "Consultando a Gemini con Google Search…" },
    found: (articles, publishers) => `${plural(articles, "artículo relacionado", "artículos relacionados")} de ${plural(publishers, "medio", "medios")}`,
    foundNote: "Relacionado no significa confirmado. Ábrelos y compáralos.",
    unfiltered: (articles, publishers) => `Google News devolvió ${plural(articles, "artículo", "artículos")} de ${plural(publishers, "medio", "medios")}`,
    unfilteredNote: {
      needsDownload: "Aún sin filtrar: algunos pueden tratar de otra cosa. Se resuelve descargando un modelo una sola vez.",
      failed: "El filtro no pudo ejecutarse esta vez: algunos pueden tratar de otra cosa."
    },
    none: "No se encontró ningún artículo que trate claramente de esto",
    noneNote: "Eso no lo hace falso. Puede ser demasiado reciente, demasiado local o estar redactado de otra forma.",
    newsDenied: "Se necesita acceso a Google News para buscar",
    newsDeniedNote: "Haz clic derecho otra vez en el texto y elige Permitir.",
    newsFailed: "No se pudo buscar en Google News",
    newsFailedNote: "Vuelve a intentarlo en un momento.",
    translationPending: "Solo se buscó con el texto original. Abre el panel lateral y haz clic en ⟳ para añadir noticias en inglés.",
    cloudFound: (sources) => `Gemini encontró ${plural(sources, "fuente", "fuentes")}`,
    cloudNone: "Gemini no encontró fuentes sobre esto",
    cloudStances: (support, contradict) => `${support} a favor, ${contradict} en contra`,
    failed: "La comprobación no terminó",
    tag: { support: "A favor", contradict: "En contra" },
    likelyTag: { support: "Quizá a favor", contradict: "Quizá en contra" },
    viewAll: "Ver todo",
    download: "Obtener el filtro",
    settings: "Abrir ajustes",
    close: "Cerrar"
  },
  ja: {
    stage: { prepare: "確認の準備をしています…", news: "Google News を検索しています…", filtering: "関連する記事を選んでいます…", labeling: "見出しと比較しています…", cloud: "Gemini が Google 検索で調べています…" },
    found: (articles, publishers) => `関連記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    foundNote: "関連があっても、正しいとは限りません。記事を開いて比べてください。",
    unfiltered: (articles, publishers) => `Google News で記事が ${articles} 件（${publishers} 媒体）見つかりました`,
    unfilteredNote: {
      needsDownload: "まだ選別していないため、別の話題が含まれる場合があります。モデルを一度ダウンロードすると選別できます。",
      failed: "今回は選別できなかったため、別の話題が含まれる場合があります。"
    },
    none: "明らかにこの内容に関する記事は見つかりませんでした",
    noneNote: "誤りという意味ではありません。新しすぎる、地域的すぎる、または表現が違う可能性があります。",
    newsDenied: "検索には Google News へのアクセス許可が必要です",
    newsDeniedNote: "もう一度テキストを右クリックし、「許可」を選んでください。",
    newsFailed: "Google News を検索できませんでした",
    newsFailedNote: "しばらくしてからもう一度お試しください。",
    translationPending: "原文だけで検索しました。サイドパネルで ⟳ をクリックすると、英語のニュースも検索します。",
    cloudFound: (sources) => `Gemini が情報源を ${sources} 件見つけました`,
    cloudNone: "Gemini は情報源を見つけられませんでした",
    cloudStances: (support, contradict) => `支持 ${support} 件、反論 ${contradict} 件`,
    failed: "確認を完了できませんでした",
    tag: { support: "支持", contradict: "反論" },
    likelyTag: { support: "支持の可能性", contradict: "反論の可能性" },
    viewAll: "すべて見る",
    download: "選別モデルを入手",
    settings: "設定を開く",
    close: "閉じる"
  },
  zh: {
    stage: { prepare: "正在准备核查…", news: "正在搜索 Google News…", filtering: "正在挑出相关报道…", labeling: "正在对照标题…", cloud: "Gemini 正在用 Google 搜索核查…" },
    found: (articles, publishers) => `找到 ${articles} 篇相关报道，来自 ${publishers} 家媒体`,
    foundNote: "相关不等于证实，请打开对照。",
    unfiltered: (articles, publishers) => `Google News 返回 ${articles} 篇报道，来自 ${publishers} 家媒体`,
    unfilteredNote: {
      needsDownload: "还没有筛选，可能有无关的内容。下载一次小模型就能筛掉。",
      failed: "这次没能筛选，可能有无关的内容。"
    },
    none: "没有找到明确讲这件事的报道",
    noneNote: "这不代表它是假的，也可能是太新、太小众，或者新闻里的说法不同。",
    newsDenied: "需要允许访问 Google News 才能搜索",
    newsDeniedNote: "请重新右键这段文字，然后选择“允许”。",
    newsFailed: "没能搜索 Google News",
    newsFailedNote: "请稍后再试一次。",
    translationPending: "这次只用原文搜索。打开侧边栏点击 ⟳，可以补上英文新闻。",
    cloudFound: (sources) => `Gemini 找到 ${sources} 个来源`,
    cloudNone: "Gemini 没有找到相关来源",
    cloudStances: (support, contradict) => `${support} 个支持，${contradict} 个反对`,
    failed: "核查没有完成",
    tag: { support: "支持", contradict: "反对" },
    likelyTag: { support: "可能支持", contradict: "可能反对" },
    viewAll: "查看全部",
    download: "获取筛选模型",
    settings: "打开设置",
    close: "关闭"
  }
};

function describeLocal({ related, publishers, filtered, labeled, denials, reason, translationPending }, copy, language) {
  if (reason === "newsDenied" || reason === "newsFailed") return { title: copy[reason], notes: [copy[`${reason}Note`]] };
  const pending = translationPending ? copy.translationPending : "";
  if (related === 0) return { title: copy.none, notes: [copy.noneNote, pending] };
  if (filtered) {
    const { denials: describeDenials, stanceUnknown } = localCopy(language);
    const note = denials > 0 ? describeDenials(denials) : labeled ? copy.foundNote : stanceUnknown;
    return { title: copy.found(related, publishers), notes: [note, pending] };
  }
  return {
    title: copy.unfiltered(related, publishers),
    notes: [copy.unfilteredNote[reason], pending],
    action: reason === "needsDownload" ? { id: "panel", label: copy.download } : null
  };
}

function describeCloud(items, summary, copy) {
  const count = (stance) => items.filter((item) => item.stance === stance).length;
  const [support, contradict] = [count("support"), count("contradict")];
  if (items.length === 0) return { title: copy.cloudNone, notes: [summary] };
  const stances = support + contradict > 0 ? ` · ${copy.cloudStances(support, contradict)}` : "";
  return { title: copy.cloudFound(items.length) + stances, notes: [summary] };
}

const toPoints = (score) => Math.round(score * 100);

// The overall score and the three rules, each with the reasons it is made of.
function describeScores({ overall_score: overall, rule_scores: scores, score_details: details }, copy) {
  if (overall == null) return { insufficient: copy.insufficient };
  return {
    value: toPoints(overall),
    label: copy.overall,
    note: copy.overallNote,
    rules: Object.keys(OVERALL_WEIGHTS).map((id) => ({
      id,
      label: copy.rules[id],
      about: copy.about[id],
      value: toPoints(scores[id]),
      // What the text lacks is worth knowing; for the news rules it is only noise.
      reasons: details[id]
        .filter(({ points }) => points !== 0 || id === "detail_richness")
        .map((reason) => ({ text: copy.reasons[reason.id](reason.count), points: reason.points }))
    }))
  };
}

export function buildCardView(verification, outputLanguage) {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = CARD_COPY[language];
  const base = { language, closeLabel: copy.close, viewAllLabel: copy.viewAll };
  const { state, mode, stage, result } = verification;
  if (state !== "done") {
    return { ...base, loading: true, title: copy.stage[mode === "cloud" ? "cloud" : stage] || copy.stage.prepare };
  }
  if (result.failed) {
    return {
      ...base,
      title: copy.failed,
      notes: [result.summary],
      items: [],
      action: result.needs_settings ? { id: "settings", label: copy.settings } : null
    };
  }

  // The checked page itself stands in when there is no evidence; it is no source.
  const evidence = result.evidence.filter((item) => item.stance !== "irrelevant" && item.source_type !== "page");
  const items = sortByStance(evidence).slice(0, MAX_ITEMS).map((item) => ({
    title: item.title,
    url: safeHref(item.url).replace(/^#$/, ""),
    byline: item.byline || "",
    stance: item.stance in copy.tag ? item.stance : "",
    // Local labels come from a small model, so they are hedged.
    tag: (mode === "cloud" ? copy.tag : copy.likelyTag)[item.stance] || ""
  }));
  const text = mode === "cloud" ? describeCloud(evidence, result.summary, copy) : describeLocal(result.coverage, copy, language);
  const score = evidence.length > 0 ? describeScores(result, SCORE_COPY[language]) : null;
  return { ...base, ...text, notes: text.notes.filter(Boolean), items, score };
}
