// ---------- Texts of the settings for automatic checks ----------
export const AUTO_COPY = {
  en: {
    heading: "Automatic checks while you read (optional)",
    about: "Off until you add a website. There, a paragraph that stays on your screen for a while is checked by itself, if it says something the news could report. It is pale yellow during the check, and stays marked only if the result is worth seeing; otherwise a small grey dot is left, which opens the details. The InfoVerify icon says “on” on these websites, then how many paragraphs were checked.",
    privacy: "On these websites, search words from what you read go to Google News without a click. Nothing is sent for other websites or incognito windows. Chrome asks for access to each website you add.",
    placeholder: "Website, e.g. bbc.com",
    add: "Add",
    remove: "Remove",
    none: "No websites yet: automatic checks are off.",
    seconds: "Seconds a paragraph must stay in view",
    invalid: "Enter the address of a website, such as bbc.com.",
    declined: (site) => `${site} was not added, because Chrome did not get your permission.`,
    added: (site) => `Added ${site}.`,
    limits: "At most one check every 15 seconds and 40 an hour, so that Google News does not block you. Not used with Cloud AI."
  },
  es: {
    heading: "Comprobaciones automáticas mientras lees (opcional)",
    about: "Desactivadas hasta que añadas un sitio web. En él, un párrafo que permanece un rato en pantalla se comprueba solo, si dice algo que las noticias podrían publicar. Se ve en amarillo claro durante la comprobación y solo queda marcado si el resultado merece la pena; si no, queda un pequeño punto gris que abre los detalles. En estos sitios, el icono de InfoVerify muestra «on» y después cuántos párrafos se comprobaron.",
    privacy: "En estos sitios, palabras de lo que lees se envían a Google News sin que hagas clic. No se envía nada de otros sitios ni de ventanas de incógnito. Chrome pide acceso para cada sitio que añadas.",
    placeholder: "Sitio web, p. ej. bbc.com",
    add: "Añadir",
    remove: "Quitar",
    none: "Aún no hay sitios: las comprobaciones automáticas están desactivadas.",
    seconds: "Segundos que un párrafo debe estar a la vista",
    invalid: "Escribe la dirección de un sitio web, como bbc.com.",
    declined: (site) => `No se añadió ${site} porque Chrome no recibió tu permiso.`,
    added: (site) => `Se añadió ${site}.`,
    limits: "Como máximo una comprobación cada 15 segundos y 40 por hora, para que Google News no te bloquee. No se usa con Cloud AI."
  },
  ja: {
    heading: "読んでいる間の自動確認（任意）",
    about: "サイトを追加するまではオフです。追加したサイトでは、画面にしばらく表示された段落のうち、ニュースになりそうな内容を自動で確認します。確認中は薄い黄色になり、見る価値のある結果のときだけ印が残ります。それ以外は小さな灰色の点が残り、クリックすると詳細が開きます。これらのサイトでは InfoVerify アイコンに「on」と表示され、その後は確認した段落の数になります。",
    privacy: "これらのサイトでは、読んでいる内容の検索語が、クリックしなくても Google News に送られます。ほかのサイトやシークレットウィンドウの内容は送りません。サイトを追加するたびに、Chrome がアクセスの許可を求めます。",
    placeholder: "サイト（例：bbc.com）",
    add: "追加",
    remove: "削除",
    none: "サイトがないため、自動確認はオフです。",
    seconds: "段落が表示され続ける秒数",
    invalid: "bbc.com のようなサイトのアドレスを入力してください。",
    declined: (site) => `Chrome で許可されなかったため、${site} は追加されませんでした。`,
    added: (site) => `${site} を追加しました。`,
    limits: "Google News に制限されないよう、15 秒に 1 回、1 時間に 40 回までです。Cloud AI では使いません。"
  },
  zh: {
    heading: "阅读时自动核查（可选）",
    about: "添加网站之前都是关闭的。在你添加的网站上，一段文字在屏幕上停留一会儿后，如果讲的是新闻可能报道的事，就会自动核查。核查时那段文字是浅黄色，结果值得看才会留下标记，否则只留一个小灰点，点开可以看细节。在这些网站上，InfoVerify 图标先显示“on”，之后显示这一页查过几段。",
    privacy: "在这些网站上，你读到的内容会有搜索词自动发给 Google News，不用你点击。其他网站和无痕窗口不会发送。每添加一个网站，Chrome 都会请你授权。",
    placeholder: "网站，例如 bbc.com",
    add: "添加",
    remove: "移除",
    none: "还没有网站，自动核查是关闭的。",
    seconds: "一段文字要停留几秒",
    invalid: "请输入网站地址，例如 bbc.com。",
    declined: (site) => `Chrome 没有得到你的授权，所以没有添加 ${site}。`,
    added: (site) => `已添加 ${site}。`,
    limits: "最多每 15 秒查一次、每小时 40 次，以免被 Google News 限制。云端 AI 模式下不使用。"
  }
};
