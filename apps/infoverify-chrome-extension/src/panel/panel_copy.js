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
    otherPage: "这个标签页已经换了网页。再点一次 InfoVerify 图标，查看这一页的核查。",
    noAddress: "Chrome 不让插件读取这个页面。在这里做的核查可以在“全部记录”里找到。",
    notFound: "网页上没有找到这段文字，所以在这里显示结果。"
  }
};
