// ---------- Localized copy for local mode: results, model download, settings ----------
import { resolveOutputLanguage } from "./language.js";

// `reason` explains a finished result, so it stays true after a later download.
const LOCAL_COPY = {
  en: {
    pill: { related: "related news found", unfiltered: "unfiltered results", none: "no related news", failed: "search failed" },
    filtering: "Checking which of these articles are about the claim.",
    filtered: (count) => `${count} article(s) are about the claim. Finishing the check.`,
    found: (hits, domains) => `Found ${hits} related article(s) from ${domains} publisher(s). Related does not mean confirmed: open them and compare with the claim.`,
    foundUnfiltered: (hits, domains) => `Google News returned ${hits} article(s) from ${domains} publisher(s). They were not checked for relevance, so some may be about something else.`,
    noneFound: "No article clearly about this claim was found. That does not make it false: it may be too new, too local, or worded differently in the news.",
    newsFailed: "Google News could not be checked, so there is nothing to compare the claim with. See the cross-validation card for details.",
    hidden: (count) => `${count} result(s) that look unrelated are listed separately below the evidence.`,
    labels: (support, contradict) => `Judging by headlines only, ${support} seem to support the claim and ${contradict} seem to contradict it. A small on-device model added these labels and can be wrong.`,
    noLabels: "No headline clearly takes a side, judging by headlines only.",
    denials: (count) => `${count} headline(s) call it false or a rumor.`,
    stanceUnknown: "Whether these articles agree with the claim was not checked.",
    reason: {
      needsDownload: "The relevance filter had not been downloaded when this check ran.",
      failed: "The relevance filter could not run this time. Click ⟳ to try again.",
      translationPending: "Only the original wording was searched, because Chrome has not downloaded the translation to English yet. Click ⟳ to download it and check again."
    },
    notice: {
      needsDownload: {
        title: "Filter out unrelated news",
        text: (size) => `Download a small model once (${size} MB) to hide articles that are not about the claim. It runs on this device and your text is not uploaded. Until then you see Google News results as they are.`
      },
      needsLabels: {
        title: "Support / contradict labels need a download",
        text: (size) => `You turned these labels on in Settings. They need another model (${size} MB). Everything else works without it.`
      },
      downloading: { title: "Downloading the local model", text: () => "Keep this panel open until it finishes. You can keep checking text meanwhile." },
      failed: { title: "The download did not finish", text: (size) => `Check the connection and that ${size} MB of disk space is free, then retry above.` }
    },
    ready: "The local model is ready.",
    readyRecheck: "The local model is ready. Click ⟳ to re-check this selection."
  },
  es: {
    pill: { related: "noticias relacionadas", unfiltered: "resultados sin filtrar", none: "sin noticias relacionadas", failed: "búsqueda fallida" },
    filtering: "Comprobando cuáles de estos artículos tratan de la afirmación.",
    filtered: (count) => `${count} artículo(s) tratan de la afirmación. Terminando la comprobación.`,
    found: (hits, domains) => `Se encontraron ${hits} artículo(s) relacionado(s) de ${domains} medio(s). Relacionado no significa confirmado: ábrelos y compáralos con la afirmación.`,
    foundUnfiltered: (hits, domains) => `Google News devolvió ${hits} artículo(s) de ${domains} medio(s). No se comprobó su relevancia, así que algunos pueden tratar de otra cosa.`,
    noneFound: "No se encontró ningún artículo que trate claramente de esta afirmación. Eso no la hace falsa: puede ser demasiado reciente, demasiado local o estar redactada de otra forma en las noticias.",
    newsFailed: "No se pudo consultar Google News, así que no hay con qué comparar la afirmación. Consulta los detalles en la tarjeta de validación cruzada.",
    hidden: (count) => `${count} resultado(s) que no parecen relacionados aparecen aparte, debajo de las evidencias.`,
    labels: (support, contradict) => `Solo por los titulares, ${support} parecen apoyar la afirmación y ${contradict} parecen contradecirla. Estas etiquetas las pone un modelo pequeño en tu dispositivo y pueden ser erróneas.`,
    noLabels: "Solo por los titulares, ninguno toma partido con claridad.",
    denials: (count) => `${count} titular(es) lo desmienten o lo llaman rumor.`,
    stanceUnknown: "No se comprobó si estos artículos coinciden con la afirmación.",
    reason: {
      needsDownload: "El filtro de relevancia no se había descargado cuando se hizo esta comprobación.",
      failed: "El filtro de relevancia no pudo ejecutarse esta vez. Haz clic en ⟳ para reintentarlo.",
      translationPending: "Solo se buscó con el texto original, porque Chrome aún no ha descargado la traducción al inglés. Haz clic en ⟳ para descargarla y repetir la comprobación."
    },
    notice: {
      needsDownload: {
        title: "Filtra las noticias no relacionadas",
        text: (size) => `Descarga una sola vez un modelo pequeño (${size} MB) para ocultar los artículos que no tratan de la afirmación. Se ejecuta en este dispositivo y tu texto no se sube. Hasta entonces verás los resultados de Google News tal cual.`
      },
      needsLabels: {
        title: "Las etiquetas a favor / en contra requieren una descarga",
        text: (size) => `Activaste estas etiquetas en los ajustes. Necesitan otro modelo (${size} MB). Todo lo demás funciona sin él.`
      },
      downloading: { title: "Descargando el modelo local", text: () => "Mantén este panel abierto hasta que termine. Mientras tanto puedes seguir comprobando textos." },
      failed: { title: "La descarga no se completó", text: (size) => `Comprueba la conexión y que haya ${size} MB libres en disco, y reintenta arriba.` }
    },
    ready: "El modelo local está listo.",
    readyRecheck: "El modelo local está listo. Haz clic en ⟳ para volver a comprobar esta selección."
  },
  ja: {
    pill: { related: "関連ニュースあり", unfiltered: "未選別の結果", none: "関連ニュースなし", failed: "検索失敗" },
    filtering: "どの記事がこの主張に関するものかを確認しています。",
    filtered: (count) => `この主張に関する記事は ${count} 件です。確認を仕上げています。`,
    found: (hits, domains) => `関連記事が ${hits} 件（${domains} 媒体）見つかりました。関連があることは、主張が正しいことを意味しません。記事を開いて比較してください。`,
    foundUnfiltered: (hits, domains) => `Google News で記事が ${hits} 件（${domains} 媒体）見つかりました。関連性は確認していないため、別の話題の記事が含まれる場合があります。`,
    noneFound: "この主張に明らかに関する記事は見つかりませんでした。主張が誤りだという意味ではなく、新しすぎる、地域的すぎる、または報道での表現が異なる可能性があります。",
    newsFailed: "Google News を確認できなかったため、主張と比較できる記事がありません。詳細はクロス検証のカードをご覧ください。",
    hidden: (count) => `無関係と思われる結果 ${count} 件は、エビデンスの下に分けて表示しています。`,
    labels: (support, contradict) => `見出しだけで見ると、主張を支持していそうな記事が ${support} 件、反論していそうな記事が ${contradict} 件あります。このラベルは端末上の小さなモデルによるもので、誤る場合があります。`,
    noLabels: "見出しだけでは、明らかに支持または反論している記事はありませんでした。",
    denials: (count) => `${count} 件の見出しが、誤りまたはデマだとしています。`,
    stanceUnknown: "これらの記事が主張と一致しているかは確認していません。",
    reason: {
      needsDownload: "この確認の時点では、関連性フィルターがダウンロードされていませんでした。",
      failed: "今回は関連性フィルターを実行できませんでした。⟳ をクリックして再試行してください。",
      translationPending: "Chrome が英語への翻訳データをまだダウンロードしていないため、原文だけで検索しました。⟳ をクリックするとダウンロードして再確認します。"
    },
    notice: {
      needsDownload: {
        title: "無関係なニュースを除外できます",
        text: (size) => `小さなモデル（${size} MB）を一度ダウンロードすると、主張と関係のない記事を隠せます。端末上で動作し、テキストは送信されません。それまでは Google News の結果をそのまま表示します。`
      },
      needsLabels: {
        title: "支持・反論ラベルにはダウンロードが必要です",
        text: (size) => `設定でこのラベルを有効にしました。別のモデル（${size} MB）が必要です。それ以外の機能はなくても使えます。`
      },
      downloading: { title: "ローカルモデルをダウンロード中です", text: () => "完了するまでこのパネルを開いたままにしてください。その間も確認を続けられます。" },
      failed: { title: "ダウンロードが完了しませんでした", text: (size) => `接続と ${size} MB の空きディスク容量を確認してから、上のボタンで再試行してください。` }
    },
    ready: "ローカルモデルの準備ができました。",
    readyRecheck: "ローカルモデルの準備ができました。⟳ をクリックすると、この選択を再確認します。"
  },
  zh: {
    pill: { related: "找到相关报道", unfiltered: "未筛选的结果", none: "没有相关报道", failed: "搜索失败" },
    filtering: "正在筛选哪些报道与这条说法有关。",
    filtered: (count) => `其中 ${count} 条与这条说法有关，正在完成核查。`,
    found: (hits, domains) => `找到 ${hits} 条相关报道，来自 ${domains} 家媒体。相关不等于证实，请打开报道与这条说法对照。`,
    foundUnfiltered: (hits, domains) => `Google News 返回 ${hits} 条报道，来自 ${domains} 家媒体。这些结果没有经过相关性筛选，其中可能有无关的内容。`,
    noneFound: "没有找到明确讲这条说法的报道。这不代表它是假的，也可能是太新、太小众，或者新闻里的说法不同。",
    newsFailed: "未能查询 Google News，因此没有可对照的报道。原因见交叉验证卡片。",
    hidden: (count) => `另有 ${count} 条看起来无关的结果，单独列在证据下方。`,
    labels: (support, contradict) => `只看标题，${support} 条看起来支持这条说法，${contradict} 条看起来反对。标签由本机的小模型判断，可能出错。`,
    noLabels: "只看标题，没有报道明显支持或反对这条说法。",
    denials: (count) => `其中 ${count} 条标题在辟谣或否认。`,
    stanceUnknown: "没有判断这些报道是支持还是反对。",
    reason: {
      needsDownload: "核查时，相关性筛选模型还没有下载。",
      failed: "这次未能运行相关性筛选，可以点击 ⟳ 重试。",
      translationPending: "Chrome 还没有下载英文翻译，所以这次只用原文搜索。点击 ⟳ 会下载翻译并重新核查。"
    },
    notice: {
      needsDownload: {
        title: "可以筛掉无关新闻",
        text: (size) => `下载一次小模型（${size} MB），就能隐藏与说法无关的报道。模型在这台设备上运行，不会上传你的文字。下载之前会直接显示 Google News 的结果。`
      },
      needsLabels: {
        title: "支持 / 反对标签需要下载模型",
        text: (size) => `你在设置里开启了这个标签，它需要另一个模型（${size} MB）。不下载也不影响其他功能。`
      },
      downloading: { title: "正在下载本地模型", text: () => "下载完成前请不要关闭侧边栏，期间可以继续核查。" },
      failed: { title: "下载没有完成", text: (size) => `请检查网络，并确认磁盘有 ${size} MB 可用空间，然后点击上方按钮重试。` }
    },
    ready: "本地模型已就绪。",
    readyRecheck: "本地模型已就绪。点击 ⟳ 可重新核查这段文字。"
  }
};

export function localCopy(outputLanguage) {
  return LOCAL_COPY[resolveOutputLanguage(outputLanguage)] || LOCAL_COPY.en;
}
