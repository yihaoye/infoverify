// ---------- Localized copy for runs and devices without a ready local AI ----------
import { resolveOutputLanguage } from "./language.js";
import { distinctDomains } from "./stance.js";

// Device requirements as published by Chrome:
// https://developer.chrome.com/docs/ai/get-started
//
// `pending` is shown while sources are listed but the AI has not judged them yet.
// `notice` describes the device right now. `reason` explains a finished result,
// so it is written in the past tense and stays true after a later download.
const LOCAL_AI_COPY = {
  en: {
    pending: (count, searching) => count > 0
      ? `Found ${count} possibly related article(s), listed below. ${searching ? "AI is refining the search and will then compare them with the claim." : "AI is comparing them with the claim."}`
      : searching ? "No articles from the quick search. AI is refining the search terms." : "No related articles found. AI is finishing the check.",
    found: (hits, domains) => `Checked with rules only: Google News returned ${hits} possibly related article(s) from ${domains} publisher(s). Without AI, nothing judged whether they support or contradict the claim, so the verdict stays "unclear". Open the evidence below to compare.`,
    empty: "Checked with rules only: Google News returned no related articles, so the verdict stays \"unclear\".",
    newsFailed: "Checked with rules only: Google News could not be checked, so the verdict stays \"unclear\". See the cross-validation card for details.",
    reason: {
      unsupported: "Chrome's built-in AI was not available on this device.",
      needsDownload: "The local AI model had not been downloaded when this check ran.",
      downloading: "The local AI model was still downloading when this check ran.",
      failed: (detail) => `The local AI could not start: ${detail}`
    },
    notice: {
      unsupported: {
        title: "Local AI can't run on this device",
        text: "Rule scores and the Google News search still work; only the AI verdict and summary are missing.\nChrome's built-in AI needs desktop Chrome, 22 GB of free disk space, and either a GPU with more than 4 GB of VRAM or 16 GB of RAM with 4 CPU cores.\nFor an AI verdict, you can switch to Cloud AI with your own Gemini API key. It sends the selected text and the page URL and title to Google."
      },
      needsDownload: {
        title: "Local AI needs a one-time download",
        text: "Click \"Download local AI\" above to start it. It is large, so use an unmetered connection. Until it is ready, checks use rule scores and Google News only."
      },
      downloading: {
        title: "Local AI is downloading",
        text: "You can keep checking text meanwhile: rule scores and Google News work without it."
      },
      failed: {
        title: "Local AI download failed",
        text: "Check that 22 GB of disk space is free and that the connection is unmetered, then retry above. Rule scores and Google News still work."
      }
    },
    ready: "Local AI is ready.",
    readyRecheck: "Local AI is ready. Click ⟳ to re-check this selection with AI.",
    openSettings: "Set up Cloud AI"
  },
  es: {
    pending: (count, searching) => count > 0
      ? `Se encontraron ${count} artículo(s) posiblemente relacionado(s), en la lista de abajo. ${searching ? "La IA está afinando la búsqueda y luego los comparará con la afirmación." : "La IA los está comparando con la afirmación."}`
      : searching ? "La búsqueda rápida no encontró artículos. La IA está afinando los términos de búsqueda." : "No se encontraron artículos relacionados. La IA está terminando la comprobación.",
    found: (hits, domains) => `Comprobado solo con reglas: Google News devolvió ${hits} artículo(s) posiblemente relacionado(s) de ${domains} medio(s). Sin IA no se evaluó si apoyan o contradicen la afirmación, así que el veredicto queda como "unclear" (no concluyente). Abre las evidencias de abajo para comparar.`,
    empty: "Comprobado solo con reglas: Google News no devolvió artículos relacionados, así que el veredicto queda como \"unclear\" (no concluyente).",
    newsFailed: "Comprobado solo con reglas: no se pudo consultar Google News, así que el veredicto queda como \"unclear\" (no concluyente). Consulta los detalles en la tarjeta de validación cruzada.",
    reason: {
      unsupported: "La IA integrada de Chrome no estaba disponible en este dispositivo.",
      needsDownload: "El modelo de IA local no se había descargado cuando se hizo esta comprobación.",
      downloading: "El modelo de IA local aún se estaba descargando cuando se hizo esta comprobación.",
      failed: (detail) => `No se pudo iniciar la IA local: ${detail}`
    },
    notice: {
      unsupported: {
        title: "La IA local no puede ejecutarse en este dispositivo",
        text: "Las puntuaciones por reglas y la búsqueda en Google News siguen funcionando; solo faltan el veredicto y el resumen de la IA.\nLa IA integrada de Chrome necesita Chrome de escritorio, 22 GB de espacio libre en disco y una GPU con más de 4 GB de VRAM o bien 16 GB de RAM con 4 núcleos de CPU.\nPara obtener un veredicto con IA, puedes cambiar a Cloud AI con tu propia clave de API de Gemini. Envía a Google el texto seleccionado y la URL y el título de la página."
      },
      needsDownload: {
        title: "La IA local requiere una descarga única",
        text: "Haz clic arriba en \"Download local AI\" para iniciarla. Es grande, así que usa una conexión sin límite de datos. Hasta que esté lista, solo se usan las puntuaciones por reglas y Google News."
      },
      downloading: {
        title: "La IA local se está descargando",
        text: "Mientras tanto puedes seguir comprobando textos: las puntuaciones por reglas y Google News funcionan sin ella."
      },
      failed: {
        title: "Falló la descarga de la IA local",
        text: "Comprueba que haya 22 GB libres en disco y que la conexión no tenga límite de datos, y reintenta arriba. Las puntuaciones por reglas y Google News siguen funcionando."
      }
    },
    ready: "La IA local está lista.",
    readyRecheck: "La IA local está lista. Haz clic en ⟳ para volver a comprobar esta selección con IA.",
    openSettings: "Configurar Cloud AI"
  },
  ja: {
    pending: (count, searching) => count > 0
      ? `関連する可能性のある記事が ${count} 件見つかりました（下に表示）。${searching ? "AI が検索語を調整しており、その後に主張と照合します。" : "AI が主張と照合しています。"}`
      : searching ? "最初の検索では記事が見つかりませんでした。AI が検索語を調整しています。" : "関連記事は見つかりませんでした。AI が確認を仕上げています。",
    found: (hits, domains) => `ルールのみで確認しました。Google News で関連する可能性のある記事が ${hits} 件（${domains} 媒体）見つかりました。AI がないため、記事が主張を支持するか反論するかは判定しておらず、結論は「unclear」（不明）のままです。下のエビデンスを開いて比較してください。`,
    empty: "ルールのみで確認しました。Google News で関連記事が見つからなかったため、結論は「unclear」（不明）のままです。",
    newsFailed: "ルールのみで確認しました。Google News を確認できなかったため、結論は「unclear」（不明）のままです。詳細はクロス検証のカードをご覧ください。",
    reason: {
      unsupported: "このデバイスでは Chrome の内蔵 AI を利用できませんでした。",
      needsDownload: "この確認の時点では、ローカル AI モデルがダウンロードされていませんでした。",
      downloading: "この確認の時点では、ローカル AI モデルがまだダウンロード中でした。",
      failed: (detail) => `ローカル AI を開始できませんでした: ${detail}`
    },
    notice: {
      unsupported: {
        title: "このデバイスではローカル AI を実行できません",
        text: "ルールによるスコアと Google News 検索は引き続き使えます。使えないのは AI による結論と要約だけです。\nChrome の内蔵 AI には、デスクトップ版 Chrome、22 GB の空きディスク容量に加え、4 GB を超える VRAM の GPU、または 16 GB の RAM と 4 コアの CPU が必要です。\nAI の結論が必要な場合は、ご自身の Gemini API キーで Cloud AI に切り替えられます。選択したテキストとページの URL・タイトルが Google に送信されます。"
      },
      needsDownload: {
        title: "ローカル AI には初回のみダウンロードが必要です",
        text: "上の「Download local AI」をクリックすると開始します。サイズが大きいため、従量制でない接続をご利用ください。準備が整うまでは、ルールによるスコアと Google News のみで確認します。"
      },
      downloading: {
        title: "ローカル AI をダウンロード中です",
        text: "その間も確認を続けられます。ルールによるスコアと Google News はローカル AI なしで動作します。"
      },
      failed: {
        title: "ローカル AI のダウンロードに失敗しました",
        text: "22 GB の空きディスク容量と、従量制でない接続を確認してから、上のボタンで再試行してください。ルールによるスコアと Google News は引き続き使えます。"
      }
    },
    ready: "ローカル AI の準備ができました。",
    readyRecheck: "ローカル AI の準備ができました。⟳ をクリックすると、この選択を AI で再確認します。",
    openSettings: "Cloud AI を設定"
  },
  zh: {
    pending: (count, searching) => count > 0
      ? `找到 ${count} 条可能相关的报道，见下方。${searching ? "AI 正在优化搜索词，之后会对照这条说法。" : "AI 正在对照这条说法。"}`
      : searching ? "快速搜索没有找到报道，AI 正在优化搜索词。" : "没有找到相关报道，AI 正在完成核查。",
    found: (hits, domains) => `本次仅用规则核查：Google News 找到 ${hits} 条可能相关的报道，来自 ${domains} 家媒体。没有 AI 判断这些报道是支持还是反驳该说法，因此结论保持“unclear”（不明确）。可以打开下方证据自行对照。`,
    empty: "本次仅用规则核查：Google News 没有找到相关报道，因此结论保持“unclear”（不明确）。",
    newsFailed: "本次仅用规则核查：未能查询 Google News，因此结论保持“unclear”（不明确）。原因见交叉验证卡片。",
    reason: {
      unsupported: "核查时，这台设备无法使用 Chrome 内置 AI。",
      needsDownload: "核查时，本地 AI 模型还没有下载。",
      downloading: "核查时，本地 AI 模型仍在下载。",
      failed: (detail) => `本地 AI 未能启动：${detail}`
    },
    notice: {
      unsupported: {
        title: "这台设备无法运行本地 AI",
        text: "规则评分和 Google News 检索照常可用，只是没有 AI 的结论和摘要。\nChrome 内置 AI 需要桌面版 Chrome、22 GB 可用磁盘空间，以及显存大于 4 GB 的显卡，或 16 GB 内存加 4 核 CPU。\n如果需要 AI 结论，可以用自己的 Gemini API key 切换到 Cloud AI。它会把选中的文字、网页地址和标题发送给 Google。"
      },
      needsDownload: {
        title: "本地 AI 需要先下载一次",
        text: "点击上方的“Download local AI”开始下载。模型较大，请使用不限流量的网络。下载完成之前，核查只使用规则评分和 Google News。"
      },
      downloading: {
        title: "本地 AI 正在下载",
        text: "下载期间可以继续核查，规则评分和 Google News 不依赖本地 AI。"
      },
      failed: {
        title: "本地 AI 下载失败",
        text: "请确认磁盘有 22 GB 可用空间、网络不限流量，然后点击上方按钮重试。规则评分和 Google News 照常可用。"
      }
    },
    ready: "本地 AI 已就绪。",
    readyRecheck: "本地 AI 已就绪。点击 ⟳ 可用 AI 重新核查这段文字。",
    openSettings: "设置 Cloud AI"
  }
};

export function localAiCopy(outputLanguage) {
  return LOCAL_AI_COPY[resolveOutputLanguage(outputLanguage)] || LOCAL_AI_COPY.en;
}

// Conclusion text for a rule-only run: what was checked, and why the verdict
// cannot be more than "unclear".
export function buildRulesOnlySummary(newsBundle, outputLanguage) {
  const copy = localAiCopy(outputLanguage);
  const items = Array.isArray(newsBundle?.items) ? newsBundle.items : [];
  if (items.length > 0) return copy.found(items.length, distinctDomains(items));
  return newsBundle?.errorMessage ? copy.newsFailed : copy.empty;
}

export function buildRulesOnlyReason(error, outputLanguage) {
  const { reason } = localAiCopy(outputLanguage);
  const text = reason[error?.localAiState];
  return typeof text === "string" ? text : reason.failed(String(error?.message || error || "unknown error"));
}
