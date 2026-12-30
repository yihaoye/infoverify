// ---------- Texts of the side panel ----------
export const PANEL_COPY = {
  en: {
    heading: "Checks on this page",
    all: "All checks",
    empty: "Nothing on this page has been checked yet. Select text, right-click it and choose “Check with InfoVerify”.",
    emptyWithButton: "Nothing on this page has been checked yet. Select text and click “Check”.",
    selectButton: "“Check” button next to text you select",
    auto: (site) => `Check automatically on ${site}`,
    autoPrivacy: "Search words from what you read here then go to Google News.",
    autoStatus: {
      on: (passed) => `On. Text that stays on your screen for a few seconds is checked, if it reads like news. Passed by so far: ${passed}.`,
      starting: "Not running in this tab yet. If this stays, reload the page.",
      untranslated: (name) => `On, but text in ${name} is passed by until you download its translation in Settings.`,
      paused: (time) => `Paused until ${time}, because Google News did not answer every search.`,
      limit: (time) => `Paused until ${time}, because 100 checks were made in the last hour.`,
      download: () => "Waiting for the on-device model. Settings show how far the download is.",
      deleted: () => "Needs the article comparison, which is not downloaded. Download it in Settings."
    },
    otherPage: "This tab shows another page now. Click the InfoVerify icon again to see its checks.",
    noAddress: "Chrome does not let extensions see this page. Checks made here are under “All checks”.",
    notFound: "The text was not found on the page, so the result is shown here."
  },
  es: {
    heading: "Comprobaciones de esta página",
    all: "Todas",
    empty: "Aún no se ha comprobado nada en esta página. Selecciona texto, haz clic derecho y elige «Check with InfoVerify».",
    emptyWithButton: "Aún no se ha comprobado nada en esta página. Selecciona texto y haz clic en «Check».",
    selectButton: "Botón «Check» junto al texto seleccionado",
    auto: (site) => `Comprobar automáticamente en ${site}`,
    autoPrivacy: "Las palabras de búsqueda de lo que leas aquí se envían a Google News.",
    autoStatus: {
      on: (passed) => `Activado. Se comprueba el texto que permanece unos segundos en pantalla, si parece una noticia. Omitidos hasta ahora: ${passed}.`,
      starting: "Aún no funciona en esta pestaña. Si no cambia, recarga la página.",
      untranslated: (name) => `Activado, pero el texto en ${name} se omite hasta que descargues su traducción en Ajustes.`,
      paused: (time) => `En pausa hasta las ${time}, porque Google News no respondió a todas las búsquedas.`,
      limit: (time) => `En pausa hasta las ${time}, porque se hicieron 100 comprobaciones en la última hora.`,
      download: () => "Esperando el modelo del dispositivo. En Ajustes se ve el progreso de la descarga.",
      deleted: () => "Necesita la comparación de artículos, que no está descargada. Descárgala en Ajustes."
    },
    otherPage: "Esta pestaña muestra ahora otra página. Haz clic otra vez en el icono de InfoVerify para ver sus comprobaciones.",
    noAddress: "Chrome no permite que las extensiones vean esta página. Lo que compruebes aquí está en «Todas».",
    notFound: "No se encontró el texto en la página, así que el resultado se muestra aquí."
  },
  ja: {
    heading: "このページの確認",
    all: "すべての確認",
    empty: "このページではまだ何も確認していません。文章を選択し、右クリックして「Check with InfoVerify」を選んでください。",
    emptyWithButton: "このページではまだ何も確認していません。文章を選択して「Check」をクリックしてください。",
    selectButton: "選択した文章の横に「Check」ボタンを表示",
    auto: (site) => `${site} で自動的に確認`,
    autoPrivacy: "ここで読んだ文章の検索語が Google News に送信されます。",
    autoStatus: {
      on: (passed) => `オンです。画面に数秒間表示された、ニュースらしい文章を確認します。これまでの対象外：${passed} 件。`,
      starting: "このタブではまだ動いていません。変わらない場合は、ページを再読み込みしてください。",
      untranslated: (name) => `オンですが、${name}の文章は、設定で翻訳をダウンロードするまで対象外です。`,
      paused: (time) => `Google News が一部の検索に応答しなかったため、${time} まで一時停止しています。`,
      limit: (time) => `直近 1 時間に 100 件確認したため、${time} まで一時停止しています。`,
      download: () => "端末内モデルのダウンロードを待っています。進み具合は設定で確認できます。",
      deleted: () => "記事の比較モデルがダウンロードされていません。設定からダウンロードしてください。"
    },
    otherPage: "このタブは別のページに移動しました。InfoVerify アイコンをもう一度クリックすると、そのページの確認が表示されます。",
    noAddress: "Chrome の制限により、拡張機能はこのページを読み取れません。ここでの確認は「すべての確認」にあります。",
    notFound: "ページ内に文章が見つからないため、ここに結果を表示しています。"
  },
  zh: {
    heading: "本页的核查",
    all: "全部记录",
    empty: "这一页还没有核查过。选中文字，右键选择“Check with InfoVerify”。",
    emptyWithButton: "这一页还没有核查过。选中文字，点“Check”。",
    selectButton: "选中文字后显示“Check”按钮",
    auto: (site) => `在 ${site} 自动核查`,
    autoPrivacy: "开启后，你在这里读到的内容会生成搜索词，发给 Google News。",
    autoStatus: {
      on: (passed) => `已开启。在屏幕上停留几秒、像新闻的文字会被核查。到现在跳过了 ${passed} 段。`,
      starting: "还没有在这个标签页运行。如果一直这样，请刷新网页。",
      untranslated: (name) => `已开启，但${name}文字会跳过，要先在设置页下载翻译。`,
      paused: (time) => `暂停到 ${time}，因为 Google News 没有回应全部搜索。`,
      limit: (time) => `暂停到 ${time}，因为一小时内已经查了 100 次。`,
      download: () => "在等本机模型下载完，进度见设置页。",
      deleted: () => "需要“文章比较”模型，但还没有下载。请在设置页下载。"
    },
    otherPage: "这个标签页已经换了网页。再点一次 InfoVerify 图标，查看这一页的核查。",
    noAddress: "Chrome 不让插件读取这个页面。在这里做的核查可以在“全部记录”里找到。",
    notFound: "网页上没有找到这段文字，所以在这里显示结果。"
  }
};
