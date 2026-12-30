// ---------- Texts of the Settings page ----------
export const OPTIONS_COPY = {
  en: {
    heading: "Settings",
    guide: "How to use it",
    history: "Your checks",
    saved: "Saved",
    general: "General",
    auto: "Automatic checks",
    language: "Language",
    languageHelp: "For results and for these pages. Headlines stay in their original language.",
    languageAuto: "Same as the browser",
    googleNews: "Search Google News",
    googleNewsHelp: "Instead of the headlines on this device, which come from the GDELT Project (gdeltproject.org). It finds more, also denials of old rumours, but short search queries are sent to Google. Chrome asks for access to news.google.com.",
    keep: "Keep my checks on this device",
    keepHelp: "Never uploaded. Turning this off does not delete what is already saved; you can do that under “Your checks”. Checks from incognito windows are not kept.",
    historyAge: {
      title: "Delete old checks",
      help: (max) => `Counted from the day of the check. Whatever you choose, only the newest ${max} you started and the newest ${max} automatic ones are kept.`,
      after: (days) => `After ${days} days`,
      never: "Never",
      question: (count, days) => `${count} ${count === 1 ? "check is" : "checks are"} older than ${days} days and will be deleted now. This cannot be undone.`,
      confirm: "Delete",
      cancel: "Cancel"
    },
    models: "Models on this device",
    model: {
      total: (size) => `${size} in use`,
      download: "Download",
      retry: "Try again",
      cancel: "Cancel",
      delete: "Delete",
      keep: "Keep it",
      states: {
        ready: "Ready",
        running: (percent) => `Downloading… ${percent}%`,
        waiting: "Waiting to download…",
        deleting: "Deleting…",
        failed: "The download did not finish. Check the connection and free disk space.",
        missing: "Not downloaded"
      },
      names: {
        news: {
          title: "Article comparison",
          about: "Removes unrelated articles, compares headlines with the text, and finds the main point of longer text. Recommended.",
          without: "Without it, results are unfiltered and get no score or colour, and automatic checks stop. It is not downloaded again until you ask for it here."
        },
        imageText: {
          title: "Image reader",
          about: "Reads the text in an image when you right-click it.",
          without: "It is downloaded again the next time you check an image."
        }
      }
    },
    translation: "Translation",
    translationHelp: "Text in other languages is translated into English before it is checked, and what the card quotes is translated back into your language. Chrome translates on this device and keeps the downloaded languages itself, so they cannot be deleted here.",
    languagePack: {
      download: "Download",
      ready: "Ready",
      running: (percent) => `Downloading… ${percent}%`,
      failed: "The download failed. Try again.",
      missing: "Not downloaded",
      unavailable: "Not available in this browser"
    },
    autoPaused: "Paused: automatic checks need the article comparison, which is not downloaded. You can download it under “Models on this device”."
  },
  es: {
    heading: "Ajustes",
    guide: "Cómo se usa",
    history: "Tus comprobaciones",
    saved: "Guardado",
    general: "General",
    auto: "Comprobaciones automáticas",
    language: "Idioma",
    languageHelp: "De los resultados y de estas páginas. Los titulares se quedan en su idioma original.",
    languageAuto: "El del navegador",
    googleNews: "Buscar en Google News",
    googleNewsHelp: "En lugar de los titulares de este dispositivo, que proceden de GDELT Project (gdeltproject.org). Encuentra más, también desmentidos de bulos antiguos, pero se envían búsquedas cortas a Google. Chrome pide acceso a news.google.com.",
    keep: "Guardar mis comprobaciones en este dispositivo",
    keepHelp: "Nunca se suben. Si lo desactivas, no se borra lo ya guardado; puedes hacerlo en «Tus comprobaciones». Las de ventanas de incógnito no se guardan.",
    historyAge: {
      title: "Eliminar las comprobaciones antiguas",
      help: (max) => `Se cuenta desde el día de la comprobación. Elijas lo que elijas, solo se guardan las ${max} últimas que iniciaste y las ${max} últimas automáticas.`,
      after: (days) => `Después de ${days} días`,
      never: "Nunca",
      question: (count, days) => `${count === 1 ? "Hay 1 comprobación" : `Hay ${count} comprobaciones`} de hace más de ${days} días que se eliminará${count === 1 ? "" : "n"} ahora. No se puede deshacer.`,
      confirm: "Eliminar",
      cancel: "Cancelar"
    },
    models: "Modelos en este dispositivo",
    model: {
      total: (size) => `${size} en uso`,
      download: "Descargar",
      retry: "Reintentar",
      cancel: "Cancelar",
      delete: "Eliminar",
      keep: "Conservar",
      states: {
        ready: "Listo",
        running: (percent) => `Descargando… ${percent}%`,
        waiting: "En espera de descarga…",
        deleting: "Eliminando…",
        failed: "La descarga no terminó. Comprueba la conexión y el espacio en disco.",
        missing: "Sin descargar"
      },
      names: {
        news: {
          title: "Comparación de artículos",
          about: "Quita los artículos no relacionados, compara los titulares con el texto y encuentra lo principal de los textos largos. Recomendado.",
          without: "Sin él, los resultados no se filtran ni tienen puntuación o color, y se detienen las comprobaciones automáticas. No se vuelve a descargar hasta que lo pidas aquí."
        },
        imageText: {
          title: "Lector de imágenes",
          about: "Lee el texto de una imagen cuando haces clic derecho en ella.",
          without: "Se descarga de nuevo la próxima vez que compruebes una imagen."
        }
      }
    },
    translation: "Traducción",
    translationHelp: "Los textos en otros idiomas se traducen al inglés antes de comprobarlos, y lo que cita la tarjeta se traduce a tu idioma. Chrome traduce en este dispositivo y guarda él mismo los idiomas descargados, por lo que no se pueden eliminar aquí.",
    languagePack: {
      download: "Descargar",
      ready: "Listo",
      running: (percent) => `Descargando… ${percent}%`,
      failed: "La descarga falló. Vuelve a intentarlo.",
      missing: "Sin descargar",
      unavailable: "No disponible en este navegador"
    },
    autoPaused: "En pausa: las comprobaciones automáticas necesitan la comparación de artículos, que no está descargada. Puedes descargarla en «Modelos en este dispositivo»."
  },
  ja: {
    heading: "設定",
    guide: "使い方",
    history: "確認の履歴",
    saved: "保存しました",
    general: "一般",
    auto: "自動確認",
    language: "言語",
    languageHelp: "結果とこれらのページの言語です。見出しは元の言語のままです。",
    languageAuto: "ブラウザーと同じ",
    googleNews: "Google News で検索",
    googleNewsHelp: "この端末にある見出し（GDELT Project、gdeltproject.org 提供）の代わりに使います。古いデマの検証記事など、より多く見つかりますが、短い検索語が Google に送られます。Chrome が news.google.com へのアクセス許可を求めます。",
    keep: "確認の結果をこの端末に保存する",
    keepHelp: "アップロードはしません。オフにしても保存済みのものはすぐには消えず、「確認の履歴」で削除できます。シークレットウィンドウでの確認は保存しません。",
    historyAge: {
      title: "古い確認を削除する",
      help: (max) => `確認した日から数えます。どれを選んでも、保存するのは自分で行った確認と自動確認のそれぞれ新しい ${max} 件までです。`,
      after: (days) => `${days} 日後`,
      never: "削除しない",
      question: (count, days) => `${days} 日より前の確認が ${count} 件あり、今すぐ削除されます。元に戻せません。`,
      confirm: "削除",
      cancel: "キャンセル"
    },
    models: "この端末のモデル",
    model: {
      total: (size) => `${size} 使用中`,
      download: "ダウンロード",
      retry: "再試行",
      cancel: "キャンセル",
      delete: "削除",
      keep: "残す",
      states: {
        ready: "準備完了",
        running: (percent) => `ダウンロード中… ${percent}%`,
        waiting: "ダウンロード待ち…",
        deleting: "削除しています…",
        failed: "ダウンロードが完了しませんでした。接続とディスクの空き容量を確認してください。",
        missing: "未ダウンロード"
      },
      names: {
        news: {
          title: "記事の比較",
          about: "無関係な記事を除き、見出しと内容を比べ、長文の要点を見つけます。推奨。",
          without: "削除すると、結果は選別されず、評価も色も付きません。自動確認も止まります。ここでダウンロードするまで、自動では再ダウンロードしません。"
        },
        imageText: {
          title: "画像の文字の読み取り",
          about: "画像を右クリックしたときに、画像内の文字を読み取ります。",
          without: "次に画像を確認するときに、もう一度ダウンロードします。"
        }
      }
    },
    translation: "翻訳",
    translationHelp: "英語以外の文章は、英語に訳してから確認します。カードに引用する英語は、あなたの言語に訳します。翻訳は Chrome がこの端末で行い、言語データも Chrome が管理するため、ここでは削除できません。",
    languagePack: {
      download: "ダウンロード",
      ready: "準備完了",
      running: (percent) => `ダウンロード中… ${percent}%`,
      failed: "ダウンロードできませんでした。もう一度お試しください。",
      missing: "未ダウンロード",
      unavailable: "このブラウザーでは使えません"
    },
    autoPaused: "停止中：自動確認に必要な「記事の比較」がダウンロードされていません。「この端末のモデル」でダウンロードできます。"
  },
  zh: {
    heading: "设置",
    guide: "使用说明",
    history: "核查历史",
    saved: "已保存",
    general: "通用",
    auto: "自动核查",
    language: "语言",
    languageHelp: "用于核查结果和这些页面。新闻标题保持原文。",
    languageAuto: "跟随浏览器",
    googleNews: "用 Google News 搜索",
    googleNewsHelp: "代替本机上的标题（来自 GDELT Project，gdeltproject.org）。能找到更多报道，包括旧谣言的辟谣，但会把简短的搜索词发给 Google。Chrome 会请你允许访问 news.google.com。",
    keep: "在本机保存核查结果",
    keepHelp: "不会上传。关闭后，已保存的不会马上删除，可以在“核查历史”里删除。无痕窗口里的核查不保存。",
    historyAge: {
      title: "自动删除旧的核查",
      help: (max) => `从核查那天算起。不管选哪一项，手动和自动的核查都各自最多保留最近 ${max} 条。`,
      after: (days) => `${days} 天后`,
      never: "不自动删除",
      question: (count, days) => `有 ${count} 条核查已超过 ${days} 天，会马上删除，不能恢复。`,
      confirm: "删除",
      cancel: "取消"
    },
    models: "本机模型",
    model: {
      total: (size) => `占用 ${size}`,
      download: "下载",
      retry: "重试",
      cancel: "取消",
      delete: "删除",
      keep: "保留",
      states: {
        ready: "已下载",
        running: (percent) => `正在下载… ${percent}%`,
        waiting: "等待下载…",
        deleting: "正在删除…",
        failed: "没有下载完。请检查网络和磁盘空间。",
        missing: "未下载"
      },
      names: {
        news: {
          title: "报道对照",
          about: "去掉无关的报道，对照标题和原文，并找出长文的重点。建议保留。",
          without: "删除后，结果不再筛选，也没有评分和颜色；自动核查会停用。除非你在这里重新下载，否则不会自动下载。"
        },
        imageText: {
          title: "图片文字识别",
          about: "在图片上点右键核查时，认出图片里的文字。",
          without: "下次核查图片时会重新下载。"
        }
      }
    },
    translation: "翻译",
    translationHelp: "其他语言的文字会先译成英文再核查，卡片引用的英文会译回你的语言。翻译由 Chrome 在本机完成，语言包也由 Chrome 保管，所以不能在这里删除。",
    languagePack: {
      download: "下载",
      ready: "已下载",
      running: (percent) => `正在下载… ${percent}%`,
      failed: "下载失败，请重试。",
      missing: "未下载",
      unavailable: "这个浏览器不支持"
    },
    autoPaused: "已暂停：自动核查需要“报道对照”模型，现在还没有下载。可以在“本机模型”里下载。"
  }
};
