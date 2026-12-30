// ---------- Texts of the settings for automatic checks ----------
export const AUTO_COPY = {
  en: {
    heading: "Automatic checks while you read (optional)",
    about: "Off until you add a website. There, a paragraph that stays on your screen for a while is checked by itself, if it says something the news could report.",
    how: "How it works",
    marks: "The paragraph is pale yellow during the check, and then it is marked green, red or grey, as after a right-click. The InfoVerify icon says “on” on these websites, then how many paragraphs were checked.",
    privacy: "The search runs on this device. If you turned on Google News in Settings, search words from what you read on these websites go there without a click. Other websites and incognito windows are left alone. Chrome asks for access to each website you add, unless you allowed all of them.",
    placeholder: "Website, e.g. bbc.com",
    add: "Add",
    remove: "Remove",
    none: "No websites yet: automatic checks are off.",
    invalid: "Enter the address of a website, such as bbc.com.",
    declined: (site) => `${site} was not added, because Chrome did not get your permission.`,
    added: (site) => `Added ${site}.`,
    limits: "At most one check every 5 seconds and 100 an hour."
  },
  es: {
    heading: "Comprobaciones automáticas mientras lees (opcional)",
    about: "Desactivadas hasta que añadas un sitio web. En él, un párrafo que permanece un rato en pantalla se comprueba solo, si dice algo que las noticias podrían publicar.",
    how: "Cómo funciona",
    marks: "El párrafo se ve en amarillo claro durante la comprobación y después queda en verde, rojo o gris, como tras un clic derecho. En estos sitios, el icono de InfoVerify muestra «on» y después cuántos párrafos se comprobaron.",
    privacy: "La búsqueda se hace en este dispositivo. Si activaste Google News en Ajustes, palabras de lo que lees en estos sitios se envían allí sin que hagas clic. Los demás sitios y las ventanas de incógnito quedan fuera. Chrome pide acceso para cada sitio que añadas, salvo que ya los hayas permitido todos.",
    placeholder: "Sitio web, p. ej. bbc.com",
    add: "Añadir",
    remove: "Quitar",
    none: "Aún no hay sitios: las comprobaciones automáticas están desactivadas.",
    invalid: "Escribe la dirección de un sitio web, como bbc.com.",
    declined: (site) => `No se añadió ${site} porque Chrome no recibió tu permiso.`,
    added: (site) => `Se añadió ${site}.`,
    limits: "Como máximo una comprobación cada 5 segundos y 100 por hora."
  },
  ja: {
    heading: "読んでいる間の自動確認（任意）",
    about: "サイトを追加するまではオフです。追加したサイトでは、画面にしばらく表示された段落のうち、ニュースになりそうな内容を自動で確認します。",
    how: "しくみ",
    marks: "確認中は薄い黄色になり、確認が終わると、段落に右クリックのときと同じ緑・赤・灰色の印が付きます。これらのサイトでは InfoVerify アイコンに「on」と表示され、その後は確認した段落の数になります。",
    privacy: "検索はこの端末内で行います。設定で Google News をオンにした場合は、これらのサイトで読んでいる内容の検索語が、クリックしなくてもそこに送られます。ほかのサイトやシークレットウィンドウは対象外です。サイトを追加するたびに、Chrome がアクセスの許可を求めます（すべてのサイトを許可済みの場合を除く）。",
    placeholder: "サイト（例：bbc.com）",
    add: "追加",
    remove: "削除",
    none: "サイトがないため、自動確認はオフです。",
    invalid: "bbc.com のようなサイトのアドレスを入力してください。",
    declined: (site) => `Chrome で許可されなかったため、${site} は追加されませんでした。`,
    added: (site) => `${site} を追加しました。`,
    limits: "5 秒に 1 回、1 時間に 100 回までです。"
  },
  zh: {
    heading: "阅读时自动核查（可选）",
    about: "添加网站之前都是关闭的。在你添加的网站上，一段文字在屏幕上停留一会儿后，如果讲的是新闻可能报道的事，就会自动核查。",
    how: "怎么运作",
    marks: "核查时那段文字是浅黄色，查完后，整段会标成绿、红或灰色，和右键核查一样。在这些网站上，InfoVerify 图标先显示“on”，之后显示这一页查过几段。",
    privacy: "搜索在这台设备上进行。如果你在设置里打开了 Google News，你在这些网站上读到的内容会有搜索词自动发给它，不用你点击。其他网站和无痕窗口不受影响。每添加一个网站，Chrome 都会请你授权，除非你已经允许所有网站。",
    placeholder: "网站，例如 bbc.com",
    add: "添加",
    remove: "移除",
    none: "还没有网站，自动核查是关闭的。",
    invalid: "请输入网站地址，例如 bbc.com。",
    declined: (site) => `Chrome 没有得到你的授权，所以没有添加 ${site}。`,
    added: (site) => `已添加 ${site}。`,
    limits: "最多每 5 秒查一次、每小时 100 次。"
  }
};
