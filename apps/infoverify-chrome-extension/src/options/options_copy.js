// ---------- Texts of the Settings page ----------
export const OPTIONS_COPY = {
  en: {
    heading: "Settings",
    guide: "How to use it",
    history: "Your checks",
    saved: "Saved",
    general: "General",
    language: "Language",
    languageHelp: "For results and for these pages. Headlines stay in their original language.",
    languageAuto: "Same as the browser",
    keep: "Keep my checks on this device",
    keepHelp: "The newest 200 you started and the newest 200 automatic ones, never uploaded. Turning this off keeps what is already saved; you can delete it under “Your checks”. Checks from incognito windows are not kept.",
    models: "Models on this device",
    model: {
      total: (size) => `${size} in use`,
      download: "Download",
      retry: "Try again",
      cancel: "Cancel",
      delete: "Delete",
      keep: "Keep it",
      separator: " · ",
      states: {
        ready: "Ready",
        running: (percent) => `Downloading… ${percent}%`,
        waiting: "Waiting to download…",
        deleting: "Deleting…",
        failed: "The download did not finish. Check the connection and free disk space.",
        missing: "Not downloaded"
      },
      notes: { cloud: "Not used in Cloud AI mode", filter: "Needs the article filter" },
      names: {
        relevance: {
          title: "Article filter",
          about: "Removes unrelated articles and finds the main point of longer English text. Recommended.",
          without: "Without it, results are unfiltered and get no score or colour, and automatic checks and support / contradict labels stop. It is not downloaded again until you ask for it here."
        },
        imageText: {
          title: "Image reader",
          about: "Reads the text in an image when you right-click it.",
          without: "It is downloaded again the next time you check an image."
        },
        stance: {
          title: "Support / contradict labels",
          about: "Optional and experimental. Marks headlines that likely support or contradict the text. It reads headlines only, leaves most unmarked, and can be wrong.",
          without: "Headlines are then no longer labeled. Everything else stays the same."
        }
      }
    },
    translation: "Translation to English",
    translationHelp: "Lets text in these languages also find English news. Chrome translates on this device and keeps the downloaded languages itself, so they cannot be deleted here.",
    languagePack: {
      download: "Download",
      ready: "Ready",
      running: (percent) => `Downloading… ${percent}%`,
      failed: "The download failed. Try again.",
      missing: "Not downloaded",
      unavailable: "Not available in this browser"
    },
    autoPaused: { cloud: "Paused: automatic checks do not run in Cloud AI mode.", filter: "Paused: automatic checks need the article filter, which is not downloaded. You can download it above." },
    advanced: "Advanced",
    mode: "Analysis mode",
    modeLocal: "Local AI",
    modeCloud: "Cloud AI (Gemini)",
    modeLocalHelp: "Searches Google News and filters the results with the models on this device. It does not decide whether a claim is true.",
    modeCloudHelp: "Sends the selected text and the page’s address and title to Google’s Gemini API with your key, and uses Google Search. Needs an API key.",
    modeDeclined: "Cloud AI needs permission to connect to the Gemini API, so Local AI stays on.",
    key: "Gemini API key",
    keyHelp: "Stored on this device only, never synced. Google Search on Gemini 3 and newer models, including the default, requires a key from a project with billing enabled.",
    keyLink: "Create a key in Google AI Studio",
    cloudModel: "Gemini model",
    cloudModelHelp: "Any Gemini model your key can use. Leave it empty for the default."
  },
  es: {
    heading: "Ajustes",
    guide: "Cómo se usa",
    history: "Tus comprobaciones",
    saved: "Guardado",
    general: "General",
    language: "Idioma",
    languageHelp: "De los resultados y de estas páginas. Los titulares se quedan en su idioma original.",
    languageAuto: "El del navegador",
    keep: "Guardar mis comprobaciones en este dispositivo",
    keepHelp: "Las 200 últimas que iniciaste y las 200 últimas automáticas; nunca se suben. Si lo desactivas, se conserva lo ya guardado; puedes borrarlo en «Tus comprobaciones». Las de ventanas de incógnito no se guardan.",
    models: "Modelos en este dispositivo",
    model: {
      total: (size) => `${size} en uso`,
      download: "Descargar",
      retry: "Reintentar",
      cancel: "Cancelar",
      delete: "Eliminar",
      keep: "Conservar",
      separator: " · ",
      states: {
        ready: "Listo",
        running: (percent) => `Descargando… ${percent}%`,
        waiting: "En espera de descarga…",
        deleting: "Eliminando…",
        failed: "La descarga no terminó. Comprueba la conexión y el espacio en disco.",
        missing: "Sin descargar"
      },
      notes: { cloud: "No se usa en el modo Cloud AI", filter: "Necesita el filtro de artículos" },
      names: {
        relevance: {
          title: "Filtro de artículos",
          about: "Quita los artículos no relacionados y encuentra lo principal de los textos largos en inglés. Recomendado.",
          without: "Sin él, los resultados no se filtran ni tienen puntuación o color, y se detienen las comprobaciones automáticas y las etiquetas a favor / en contra. No se vuelve a descargar hasta que lo pidas aquí."
        },
        imageText: {
          title: "Lector de imágenes",
          about: "Lee el texto de una imagen cuando haces clic derecho en ella.",
          without: "Se descarga de nuevo la próxima vez que compruebes una imagen."
        },
        stance: {
          title: "Etiquetas a favor / en contra",
          about: "Opcional y experimental. Marca los titulares que probablemente apoyan o contradicen el texto. Solo lee titulares, deja la mayoría sin marcar y puede equivocarse.",
          without: "Los titulares dejan de llevar etiquetas. Lo demás no cambia."
        }
      }
    },
    translation: "Traducción al inglés",
    translationHelp: "Permite que los textos en estos idiomas encuentren también noticias en inglés. Chrome traduce en este dispositivo y guarda él mismo los idiomas descargados, por lo que no se pueden eliminar aquí.",
    languagePack: {
      download: "Descargar",
      ready: "Listo",
      running: (percent) => `Descargando… ${percent}%`,
      failed: "La descarga falló. Vuelve a intentarlo.",
      missing: "Sin descargar",
      unavailable: "No disponible en este navegador"
    },
    autoPaused: { cloud: "En pausa: las comprobaciones automáticas no funcionan en el modo Cloud AI.", filter: "En pausa: las comprobaciones automáticas necesitan el filtro de artículos, que no está descargado. Puedes descargarlo más arriba." },
    advanced: "Avanzado",
    mode: "Modo de análisis",
    modeLocal: "Local AI",
    modeCloud: "Cloud AI (Gemini)",
    modeLocalHelp: "Busca en Google News y filtra los resultados con los modelos de este dispositivo. No decide si una afirmación es cierta.",
    modeCloudHelp: "Envía el texto seleccionado y la dirección y el título de la página a la API de Gemini de Google con tu clave, y usa Google Search. Necesita una clave de API.",
    modeDeclined: "Cloud AI necesita permiso para conectarse a la API de Gemini, así que se mantiene Local AI.",
    key: "Clave de API de Gemini",
    keyHelp: "Se guarda solo en este dispositivo y nunca se sincroniza. Google Search en Gemini 3 y modelos posteriores, incluido el predeterminado, exige una clave de un proyecto con facturación activada.",
    keyLink: "Crear una clave en Google AI Studio",
    cloudModel: "Modelo de Gemini",
    cloudModelHelp: "Cualquier modelo de Gemini que admita tu clave. Déjalo vacío para usar el predeterminado."
  },
  ja: {
    heading: "設定",
    guide: "使い方",
    history: "確認の履歴",
    saved: "保存しました",
    general: "一般",
    language: "言語",
    languageHelp: "結果とこれらのページの言語です。見出しは元の言語のままです。",
    languageAuto: "ブラウザーと同じ",
    keep: "確認の結果をこの端末に保存する",
    keepHelp: "自分で行った確認と自動確認を、それぞれ新しいものから 200 件まで保存し、アップロードはしません。オフにしても保存済みのものは残り、「確認の履歴」で削除できます。シークレットウィンドウでの確認は保存しません。",
    models: "この端末のモデル",
    model: {
      total: (size) => `${size} 使用中`,
      download: "ダウンロード",
      retry: "再試行",
      cancel: "キャンセル",
      delete: "削除",
      keep: "残す",
      separator: "・",
      states: {
        ready: "準備完了",
        running: (percent) => `ダウンロード中… ${percent}%`,
        waiting: "ダウンロード待ち…",
        deleting: "削除しています…",
        failed: "ダウンロードが完了しませんでした。接続とディスクの空き容量を確認してください。",
        missing: "未ダウンロード"
      },
      notes: { cloud: "Cloud AI では使いません", filter: "記事フィルターが必要です" },
      names: {
        relevance: {
          title: "記事フィルター",
          about: "無関係な記事を除き、英語の長文の要点を見つけます。推奨。",
          without: "削除すると、結果は選別されず、評価も色も付きません。自動確認と支持・反論のラベルも止まります。ここでダウンロードするまで、自動では再ダウンロードしません。"
        },
        imageText: {
          title: "画像の文字の読み取り",
          about: "画像を右クリックしたときに、画像内の文字を読み取ります。",
          without: "次に画像を確認するときに、もう一度ダウンロードします。"
        },
        stance: {
          title: "支持・反論のラベル",
          about: "任意の試験的な機能です。内容を支持または反論していそうな見出しに印を付けます。見出しだけを読むため、多くには印が付かず、間違えることもあります。",
          without: "見出しにラベルが付かなくなります。ほかの機能は変わりません。"
        }
      }
    },
    translation: "英語への翻訳",
    translationHelp: "これらの言語の文章でも、英語のニュースを探せるようになります。翻訳は Chrome がこの端末で行い、言語データも Chrome が管理するため、ここでは削除できません。",
    languagePack: {
      download: "ダウンロード",
      ready: "準備完了",
      running: (percent) => `ダウンロード中… ${percent}%`,
      failed: "ダウンロードできませんでした。もう一度お試しください。",
      missing: "未ダウンロード",
      unavailable: "このブラウザーでは使えません"
    },
    autoPaused: { cloud: "停止中：Cloud AI では自動確認は動きません。", filter: "停止中：自動確認に必要な記事フィルターがダウンロードされていません。上でダウンロードできます。" },
    advanced: "詳細設定",
    mode: "分析モード",
    modeLocal: "Local AI",
    modeCloud: "Cloud AI（Gemini）",
    modeLocalHelp: "Google News を検索し、この端末のモデルで結果を選別します。内容が正しいかどうかは判断しません。",
    modeCloudHelp: "選択した文章とページのアドレス・タイトルを、あなたのキーで Google の Gemini API に送り、Google 検索を使います。API キーが必要です。",
    modeDeclined: "Cloud AI には Gemini API への接続の許可が必要なため、Local AI のままにしました。",
    key: "Gemini API キー",
    keyHelp: "この端末にだけ保存し、同期しません。既定のモデルを含む Gemini 3 以降で Google 検索を使うには、課金が有効なプロジェクトのキーが必要です。",
    keyLink: "Google AI Studio でキーを作成",
    cloudModel: "Gemini のモデル",
    cloudModelHelp: "キーで使える Gemini のモデルを指定できます。空欄の場合は既定のモデルを使います。"
  },
  zh: {
    heading: "设置",
    guide: "使用说明",
    history: "核查历史",
    saved: "已保存",
    general: "通用",
    language: "语言",
    languageHelp: "用于核查结果和这些页面。新闻标题保持原文。",
    languageAuto: "跟随浏览器",
    keep: "在本机保存核查结果",
    keepHelp: "手动和自动的核查各保留最近 200 条，不会上传。关闭后，已保存的仍会保留，可以在“核查历史”里删除。无痕窗口里的核查不保存。",
    models: "本机模型",
    model: {
      total: (size) => `占用 ${size}`,
      download: "下载",
      retry: "重试",
      cancel: "取消",
      delete: "删除",
      keep: "保留",
      separator: " · ",
      states: {
        ready: "已下载",
        running: (percent) => `正在下载… ${percent}%`,
        waiting: "等待下载…",
        deleting: "正在删除…",
        failed: "没有下载完。请检查网络和磁盘空间。",
        missing: "未下载"
      },
      notes: { cloud: "云端 AI 模式下不使用", filter: "需要先有报道筛选模型" },
      names: {
        relevance: {
          title: "报道筛选",
          about: "去掉无关的报道，并找出英文长文的重点。建议保留。",
          without: "删除后，结果不再筛选，也没有评分和颜色；自动核查和支持/反对标签会停用。除非你在这里重新下载，否则不会自动下载。"
        },
        imageText: {
          title: "图片文字识别",
          about: "在图片上点右键核查时，认出图片里的文字。",
          without: "下次核查图片时会重新下载。"
        },
        stance: {
          title: "支持/反对标签",
          about: "可选的实验功能。标出可能支持或反对这段文字的新闻标题。它只看标题，多数不会标，也可能标错。",
          without: "删除后，新闻标题不再带标签，其他功能不变。"
        }
      }
    },
    translation: "翻译成英文",
    translationHelp: "让这些语言的文字也能找到英文新闻。翻译由 Chrome 在本机完成，语言包也由 Chrome 保管，所以不能在这里删除。",
    languagePack: {
      download: "下载",
      ready: "已下载",
      running: (percent) => `正在下载… ${percent}%`,
      failed: "下载失败，请重试。",
      missing: "未下载",
      unavailable: "这个浏览器不支持"
    },
    autoPaused: { cloud: "已暂停：云端 AI 模式下不会自动核查。", filter: "已暂停：自动核查需要报道筛选模型，现在还没有下载。可以在上面下载。" },
    advanced: "高级",
    mode: "分析模式",
    modeLocal: "本地 AI",
    modeCloud: "云端 AI（Gemini）",
    modeLocalHelp: "搜索 Google News，用本机模型筛选结果。不判断说法是真是假。",
    modeCloudHelp: "用你的密钥把选中的文字、网页地址和标题发给 Google 的 Gemini API，并使用 Google 搜索。需要 API 密钥。",
    modeDeclined: "云端 AI 需要连接 Gemini API 的权限，所以仍使用本地 AI。",
    key: "Gemini API 密钥",
    keyHelp: "只保存在本机，不会同步。Gemini 3 及更新的模型（包括默认模型）使用 Google 搜索时，密钥所属的项目必须开通付费。",
    keyLink: "在 Google AI Studio 创建密钥",
    cloudModel: "Gemini 模型",
    cloudModelHelp: "可以填你的密钥能用的任何 Gemini 模型，留空则用默认模型。"
  }
};
