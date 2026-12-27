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
      notes: { filter: "Needs the article filter" },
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
    autoPaused: "Paused: automatic checks need the article filter, which is not downloaded. You can download it above."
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
      notes: { filter: "Necesita el filtro de artículos" },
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
    autoPaused: "En pausa: las comprobaciones automáticas necesitan el filtro de artículos, que no está descargado. Puedes descargarlo más arriba."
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
      notes: { filter: "記事フィルターが必要です" },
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
    autoPaused: "停止中：自動確認に必要な記事フィルターがダウンロードされていません。上でダウンロードできます。"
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
      notes: { filter: "需要先有报道筛选模型" },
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
    autoPaused: "已暂停：自动核查需要报道筛选模型，现在还没有下载。可以在上面下载。"
  }
};
