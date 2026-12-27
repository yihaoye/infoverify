// ---------- What the card says while an image is read ----------
// Plain data like that of card_view.js; card.js draws it.
import { resolveOutputLanguage } from "../modules/language.js";
import { CARD_COPY } from "../card/card_view.js";

const IMAGE_COPY = {
  en: {
    download: (percent) => `Downloading the image reader (31 MB, once)… ${percent}%`,
    reading: "Reading the text in the image…",
    private: "The image is read on this device and not uploaded.",
    ready: "Is this the text to check?",
    readyNote: "Read from the image. Correct mistakes and delete what does not matter.",
    partNote: "Only the part of the image that was on screen could be read. To read the rest, scroll to it and right-click again.",
    question: "Text to check",
    submit: "Fact check",
    none: "No text was found in this image",
    noneNote: "Unusual lettering and very small text may not be recognized.",
    failed: "The image could not be read",
    failedNotes: { download: "The image reader could not be downloaded. Check the connection and try again.", access: "This page does not let extensions read the image. Opening the image in its own tab may help.", read: "Please try again in a moment." }
  },
  es: {
    download: (percent) => `Descargando el lector de imágenes (31 MB, una sola vez)… ${percent}%`,
    reading: "Leyendo el texto de la imagen…",
    private: "La imagen se lee en este dispositivo y no se sube.",
    ready: "¿Es este el texto que se debe comprobar?",
    readyNote: "Leído de la imagen. Corrige los errores y borra lo que no importe.",
    partNote: "Solo se pudo leer la parte de la imagen que estaba en pantalla. Para leer el resto, desplázate hasta él y haz clic derecho otra vez.",
    question: "Texto para comprobar",
    submit: "Comprobar",
    none: "No se encontró texto en esta imagen",
    noneNote: "Puede que no se reconozcan letras poco comunes ni texto muy pequeño.",
    failed: "No se pudo leer la imagen",
    failedNotes: { download: "No se pudo descargar el lector de imágenes. Revisa la conexión y vuelve a intentarlo.", access: "Esta página no permite que las extensiones lean la imagen. Puede ayudar abrirla en su propia pestaña.", read: "Vuelve a intentarlo en un momento." }
  },
  ja: {
    download: (percent) => `画像の読み取りモデルをダウンロードしています（31 MB、初回のみ）… ${percent}%`,
    reading: "画像の文字を読み取っています…",
    private: "画像はこの端末で読み取り、アップロードしません。",
    ready: "確認する文章はこれでよいですか？",
    readyNote: "画像から読み取りました。誤りを直し、不要な部分を消してください。",
    partNote: "画面に表示されていた部分だけを読み取りました。残りを読み取るには、スクロールしてもう一度右クリックしてください。",
    question: "確認する文章",
    submit: "確認する",
    none: "この画像に文字は見つかりませんでした",
    noneNote: "特殊な書体やとても小さい文字は読み取れないことがあります。",
    failed: "画像を読み取れませんでした",
    failedNotes: { download: "読み取りモデルをダウンロードできませんでした。接続を確認して、もう一度お試しください。", access: "このページでは拡張機能が画像を読み取れません。画像を別のタブで開くと読み取れる場合があります。", read: "しばらくしてからもう一度お試しください。" }
  },
  zh: {
    download: (percent) => `正在下载识别图片文字的模型（31 MB，只需一次）… ${percent}%`,
    reading: "正在识别图片里的文字…",
    private: "图片只在本机识别，不会上传。",
    ready: "要核查的是这段文字吗？",
    readyNote: "这是从图片里认出来的。请改正认错的字，删掉无关的内容。",
    partNote: "只识别了图片当时露在屏幕上的部分。要识别其余部分，请滚动过去再点一次右键。",
    question: "要核查的文字",
    submit: "开始核查",
    none: "这张图片里没有找到文字",
    noneNote: "特殊字体和很小的字可能认不出来。",
    failed: "没能读取这张图片",
    failedNotes: { download: "识别模型没有下载成功。请检查网络后再试一次。", access: "这个网页不让插件读取图片。可以试试在新标签页里打开图片。", read: "请稍后再试一次。" }
  }
};

// `image` is an entry of image_store.js.
export function buildImageView(image, outputLanguage) {
  const language = resolveOutputLanguage(outputLanguage);
  const copy = IMAGE_COPY[language];
  const base = { language, closeLabel: CARD_COPY[language].close };
  if (image.state === "reading") {
    const title = image.stage === "download" ? copy.download(image.percent) : copy.reading;
    return { ...base, loading: true, title, notes: [copy.private] };
  }
  if (image.state === "failed") return { ...base, title: copy.failed, notes: [copy.failedNotes[image.failure] || copy.failedNotes.read] };
  if (!image.text) return { ...base, title: copy.none, notes: [image.isPart ? copy.partNote : copy.noneNote] };
  return {
    ...base,
    title: copy.ready,
    notes: [copy.readyNote, ...(image.isPart ? [copy.partNote] : [])],
    form: { type: "CHECK_IMAGE_TEXT", runId: image.runId, question: copy.question, submit: copy.submit, text: image.text, rows: 7 }
  };
}
