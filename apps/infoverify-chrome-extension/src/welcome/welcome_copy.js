// ---------- Texts of the welcome page ----------
export const WELCOME_COPY = {
  en: {
    heading: "See who else reports it",
    intro: "InfoVerify looks up a text you select in the news and shows how many publishers report it.",
    tryHeading: "Try it here",
    steps: ["Click one of the sentences below to select it.", "Right-click it and choose “Check with InfoVerify”.", "The result appears next to the text. Click it for the articles."],
    preparing: (percent) => `Getting ready: downloading the models that compare articles with the text (577 MB, once)… ${percent}%. Until then, results are unfiltered.`,
    failed: "The filter could not be downloaded, so results are unfiltered for now. Check the connection and free disk space.",
    retry: "Try again",
    ready: "Ready to try.",
    colorsHeading: "What the colours mean",
    colors: { covered: "Several publishers report it and a headline says the same, or Wikipedia does. That does not prove it is true.", disputed: "Publishers deny it or report the opposite.", unclear: "Too few reports, or no headline clearly says the same." },
    privacyHeading: "What it can access",
    privacy: ["Google News: it only reads search results. It never changes any of your data, there or anywhere else. Chrome uses the same fixed wording for every website access.", "Web pages: only the page where you choose “Check with InfoVerify” or click the InfoVerify icon, and websites you add for automatic checks. With the “Check” button on, Chrome gives access to all websites, which is used only to show the button and the marks of your earlier checks.", "Short search queries go to Google News, and a few key words to English Wikipedia when you start a check yourself. For text in some other languages, the Wikipedia in that language is asked too. The comparison with the articles runs on your device. No account needed.", "Your checks are saved with the address of the page, on this device only. You can delete them, or turn saving off in Settings."],
    more: "Click the InfoVerify icon in the toolbar to see the checks on the page you are reading. “All checks” there leads to the others and to the settings."
  },
  es: {
    heading: "Mira quién más lo publica",
    intro: "InfoVerify busca en las noticias el texto que seleccionas y muestra cuántos medios lo publican.",
    tryHeading: "Pruébalo aquí",
    steps: ["Haz clic en una de las frases de abajo para seleccionarla.", "Haz clic derecho y elige «Check with InfoVerify».", "El resultado aparece junto al texto. Haz clic en él para ver los artículos."],
    preparing: (percent) => `Preparando: se descargan los modelos que comparan los artículos con el texto (577 MB, una sola vez)… ${percent}%. Hasta entonces, los resultados no se filtran.`,
    failed: "No se pudo descargar el filtro, así que por ahora los resultados no se filtran. Comprueba la conexión y el espacio en disco.",
    retry: "Reintentar",
    ready: "Listo para probar.",
    colorsHeading: "Qué significan los colores",
    colors: { covered: "Varios medios lo publican y un titular dice lo mismo, o lo dice Wikipedia. Eso no demuestra que sea cierto.", disputed: "Hay medios que lo desmienten o publican lo contrario.", unclear: "Muy pocas noticias, o ningún titular dice claramente lo mismo." },
    privacyHeading: "A qué tiene acceso",
    privacy: ["Google News: solo lee resultados de búsqueda. Nunca cambia tus datos, ni allí ni en otro sitio. Chrome usa el mismo texto fijo para cualquier acceso a un sitio web.", "Páginas web: solo la página en la que eliges «Check with InfoVerify» o haces clic en el icono de InfoVerify, y los sitios que añadas para las comprobaciones automáticas. Con el botón «Check» activado, Chrome da acceso a todos los sitios, y solo se usa para mostrar el botón y las marcas de tus comprobaciones anteriores.", "A Google News se envían búsquedas cortas y, cuando inicias tú la comprobación, algunas palabras clave a la Wikipedia en inglés. Si el texto está en otro idioma, en algunos casos también a la Wikipedia en ese idioma. La comparación con los artículos se hace en tu dispositivo. No necesitas una cuenta.", "Tus comprobaciones se guardan con la dirección de la página, solo en este dispositivo. Puedes borrarlas o desactivar el guardado en los ajustes."],
    more: "Haz clic en el icono de InfoVerify en la barra de herramientas para ver las comprobaciones de la página que estás leyendo. Desde ahí, «Todas» te lleva a las demás y a los ajustes."
  },
  ja: {
    heading: "ほかに誰が報じているかを確認",
    intro: "InfoVerify は、選択した文章をニュースで調べ、いくつの媒体が報じているかを表示します。",
    tryHeading: "ここで試す",
    steps: ["下の文のどちらかをクリックして選択します。", "右クリックして「Check with InfoVerify」を選びます。", "結果が文章の横に表示されます。クリックすると記事を確認できます。"],
    preparing: (percent) => `準備中：記事と内容を比べるモデルをダウンロードしています（577 MB、初回のみ）… ${percent}%。完了するまで、結果は選別されません。`,
    failed: "フィルターをダウンロードできなかったため、今は結果が選別されません。接続とディスクの空き容量を確認してください。",
    retry: "再試行",
    ready: "準備ができました。",
    colorsHeading: "色の意味",
    colors: { covered: "複数の媒体が報じて同じ内容の見出しがあるか、ウィキペディアに同じ内容があります。正しいという証明ではありません。", disputed: "否定する媒体や、反対の内容を報じる媒体があります。", unclear: "報道が少ないか、同じ内容だと言える見出しがありません。" },
    privacyHeading: "アクセスする範囲",
    privacy: ["Google News：検索結果を読むだけです。Google News でもほかの場所でも、データを変更することはありません。Chrome は、サイトへのアクセスにはどれも同じ決まった文を表示します。", "ウェブページ：「Check with InfoVerify」を選んだページか InfoVerify アイコンをクリックしたページと、自動確認に追加したサイトだけです。「Check」ボタンをオンにすると、Chrome はすべてのサイトへのアクセスを許可しますが、使うのはボタンと以前の確認の印を表示するためだけです。", "短い検索語が Google News に送られ、自分で確認を始めたときは、いくつかのキーワードが英語版ウィキペディアにも送られます。英語以外の一部の言語の文章では、その言語版のウィキペディアにも送られます。記事との比較は端末内で行います。アカウントは不要です。", "確認した内容は、ページのアドレスとともにこの端末にだけ保存されます。削除したり、設定で保存をオフにしたりできます。"],
    more: "ツールバーの InfoVerify アイコンをクリックすると、今読んでいるページの確認が表示されます。そこの「すべての確認」から、ほかの確認と設定を開けます。"
  },
  zh: {
    heading: "看看还有谁在报道",
    intro: "InfoVerify 会在新闻里搜索你选中的文字，告诉你有几家媒体报道。",
    tryHeading: "在这里试一下",
    steps: ["点一下下面的句子，选中它。", "点右键，选择“Check with InfoVerify”。", "结果会显示在文字旁边，点它可以看报道。"],
    preparing: (percent) => `正在准备：下载用来对照报道的模型（577 MB，只需一次）… ${percent}%。下载完成前，结果不会筛选。`,
    failed: "筛选模型没有下载成功，结果暂时不会筛选。请检查网络和磁盘空间。",
    retry: "重试",
    ready: "已准备好，可以试了。",
    colorsHeading: "颜色的意思",
    colors: { covered: "多家媒体报道，而且有标题说了同样的事，或者维基百科里有同样的说法，但不等于证实。", disputed: "有媒体否认、辟谣，或报道相反。", unclear: "报道太少，或者没有标题明确说同样的事。" },
    privacyHeading: "它能访问什么",
    privacy: ["Google News：只读取搜索结果，不会修改你在那里或其他地方的任何数据。Chrome 对所有网站授权都用同一句固定的提示。", "网页：只有你选择“Check with InfoVerify”或点击 InfoVerify 图标的页面，以及你为自动核查添加的网站。打开“Check”按钮后，Chrome 会给它所有网站的权限，只用来显示这个按钮和你以前核查的标记。", "简短的搜索词会发给 Google News；你自己点核查时，还会把几个关键词发给英文维基百科；部分其他语言的文字，也会发给该语言的维基百科。和报道的比较在你的设备上进行。不需要账号。", "核查记录会连同网页地址保存，只存在这台设备上。可以删除，也可以在设置里关闭保存。"],
    more: "点击工具栏里的 InfoVerify 图标，可以看当前网页的核查。那里的“全部记录”可以打开其他记录和设置。"
  }
};
