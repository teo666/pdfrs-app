// What the store images and the promo video show: the sample document (an
// annual report made up for the purpose, printed to PDF by Chromium) and the
// labels the scripts click, per language. Shared by make-store-images.mjs
// and make-promo-video.mjs.

/** What changes with the language: the sample document, and the labels the script clicks. */
export const LANGUAGES = {
  it: {
    open: 'Apri file',
    tools: 'Strumenti',
    applyWatermark: 'Applica filigrana',
    file: 'Relazione-2026.pdf',
    title: 'Relazione annuale 2026',
    subtitle: 'Laboratorio di ricerca · Sintesi per il consiglio',
    sections: [
      ['Il nostro anno', 'Abbiamo completato tre progetti, avviato due collaborazioni e pubblicato sei studi. Il gruppo è cresciuto da 12 a 17 persone e i tempi di consegna si sono ridotti di un terzo.'],
      ['Risultati', 'I nuovi strumenti di analisi hanno ridotto il tempo medio di elaborazione da 40 a 18 minuti per campione. La qualità dei dati, misurata sulle verifiche esterne, è salita al 98,7%.'],
      ['Bilancio', 'Le entrate sono cresciute del 14% rispetto all’anno precedente, grazie ai contratti con l’industria. Il 60% della spesa è andato al personale, il 25% alle attrezzature.'],
      ['Prossimi passi', 'Nel 2027 apriremo una sede a Torino, porteremo i laboratori a lavorare in continuo e renderemo pubblici i nostri dati, come già il codice.'],
      ['Ringraziamenti', 'Grazie a chi ha lavorato con noi quest’anno, ai partner e ai revisori che hanno letto queste pagine prima di voi.'],
    ],
    quarters: ['T1', 'T2', 'T3', 'T4'],
  },
  en: {
    open: 'Open files',
    tools: 'Tools',
    applyWatermark: 'Apply watermark',
    file: 'Annual-report-2026.pdf',
    appendixFile: 'Appendix-data-tables.pdf',
    appendixTitle: 'Appendix · Data tables',
    title: 'Annual report 2026',
    subtitle: 'Research lab · Summary for the board',
    sections: [
      ['Our year', 'We completed three projects, started two partnerships and published six studies. The team grew from 12 to 17 people, and delivery times fell by a third.'],
      ['Results', 'The new analysis tools cut the average processing time from 40 to 18 minutes per sample. Data quality, measured by external checks, rose to 98.7%.'],
      ['Budget', 'Income grew by 14% on the previous year, thanks to industry contracts. 60% of spending went to staff, 25% to equipment.'],
      ['Next steps', 'In 2027 we will open an office in Turin, run the labs around the clock, and publish our data, as we already do our code.'],
      ['Thanks', 'Thanks to everyone who worked with us this year, to our partners, and to the reviewers who read these pages before you.'],
    ],
    quarters: ['Q1', 'Q2', 'Q3', 'Q4'],
  },
}

/** The sample document: a cover and one page per section, each with a small chart. */
export function sampleHtml(lang) {
  const l = LANGUAGES[lang]
  const colours = ['#2f5bd3', '#1a9e77', '#d95f02', '#7570b3', '#e7298a']
  const chart = (seed) => {
    const bars = l.quarters
      .map((q, i) => {
        const h = 40 + ((seed * 37 + i * 53) % 110)
        return `<rect x="${30 + i * 90}" y="${170 - h}" width="56" height="${h}" rx="4" fill="${colours[(seed + i) % 5]}"/>
          <text x="${58 + i * 90}" y="192" text-anchor="middle" font-size="14" fill="#555">${q}</text>`
      })
      .join('')
    return `<svg viewBox="0 0 400 200" width="100%"><line x1="20" y1="170" x2="390" y2="170" stroke="#ccc"/>${bars}</svg>`
  }
  const pages = l.sections
    .map(
      ([title, text], i) => `
      <section class="page">
        <header><span>${l.title}</span><span>${i + 2}</span></header>
        <h2>${title}</h2>
        <p>${text}</p>
        <p>${text}</p>
        <figure>${chart(i + 1)}</figure>
        <p class="muted">${text.split('. ')[0]}.</p>
      </section>`,
    )
    .join('')
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0 }
    body { margin: 0; font: 13pt/1.55 Georgia, serif; color: #1c2026 }
    .page { box-sizing: border-box; height: 297mm; padding: 22mm 22mm; page-break-after: always }
    .cover { background: linear-gradient(160deg, #1d3a8a, #2f5bd3 55%, #6f8ff0); color: #fff; display: flex; flex-direction: column; justify-content: flex-end }
    .cover h1 { font: 700 36pt/1.1 system-ui, sans-serif; margin: 0 0 8mm }
    .cover p { font: 15pt system-ui, sans-serif; opacity: .85; margin: 0 0 30mm }
    header { display: flex; justify-content: space-between; font: 10pt system-ui, sans-serif; color: #888; border-bottom: 1px solid #ddd; padding-bottom: 3mm; margin-bottom: 10mm }
    h2 { font: 700 22pt system-ui, sans-serif; color: #2f5bd3; margin: 0 0 6mm }
    figure { margin: 8mm 0 }
    .muted { color: #666; font-style: italic }
  </style></head><body>
    <section class="page cover"><h1>${l.title}</h1><p>${l.subtitle}</p></section>
    ${pages}
  </body></html>`
}

/** A second, shorter sample: an appendix of data tables, to merge with the report. */
export function appendixHtml(lang) {
  const l = LANGUAGES[lang]
  const table = (seed) => {
    const rows = l.quarters
      .map((q, i) => `<tr><td>${q}</td>${[0, 1, 2].map((c) => `<td>${(seed * 13 + i * 7 + c * 29) % 90 + 10}</td>`).join('')}</tr>`)
      .join('')
    return `<table><thead><tr><th></th><th>A</th><th>B</th><th>C</th></tr></thead><tbody>${rows}</tbody></table>`
  }
  const pages = [1, 2, 3]
    .map(
      (n) => `<section class="page"><header><span>${l.appendixTitle ?? 'Appendix'}</span><span>A${n}</span></header>
        <h2>${l.appendixTitle ?? 'Appendix'} ${n}</h2>${table(n)}${table(n + 3)}</section>`,
    )
    .join('')
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0 }
    body { margin: 0; font: 13pt/1.5 system-ui, sans-serif; color: #1c2026 }
    .page { box-sizing: border-box; height: 297mm; padding: 22mm; page-break-after: always }
    .cover { background: linear-gradient(160deg, #0f6b4f, #1a9e77 55%, #6fd1ad); color: #fff; display: flex; flex-direction: column; justify-content: flex-end }
    .cover h1 { font: 700 34pt/1.1 system-ui, sans-serif; margin: 0 0 30mm }
    header { display: flex; justify-content: space-between; font-size: 10pt; color: #888; border-bottom: 1px solid #ddd; padding-bottom: 3mm; margin-bottom: 10mm }
    h2 { font-size: 20pt; color: #1a9e77; margin: 0 0 6mm }
    table { width: 100%; border-collapse: collapse; margin: 0 0 10mm; font-size: 12pt }
    th, td { border-bottom: 1px solid #e3e6ea; padding: 3mm; text-align: right }
    th:first-child, td:first-child { text-align: left; color: #555 }
    thead th { background: #eaf6f1; color: #0f6b4f }
  </style></head><body>
    <section class="page cover"><h1>${l.appendixTitle ?? 'Appendix'}</h1></section>
    ${pages}
  </body></html>`
}
