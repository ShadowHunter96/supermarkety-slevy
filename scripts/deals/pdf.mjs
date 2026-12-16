import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

/** Positioned text of every page; `y` is the baseline measured from the top of the page. */
export async function readPdfPages(data) {
  const document = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise
  const pages = []
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number)
    const { height } = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    pages.push({
      number,
      items: content.items
        .filter((item) => item.str.trim())
        .map((item) => ({
          s: item.str.trim(),
          x: item.transform[4],
          y: height - item.transform[5],
          h: Math.hypot(item.transform[2], item.transform[3]),
          w: item.width,
        })),
    })
  }
  return pages
}
