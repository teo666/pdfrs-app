<p align="center">
  <img src="public/favicon.svg" width="88" height="88" alt="">
</p>

<h1 align="center">pdfrs</h1>

<p align="center">
  <strong>Editor PDF che gira interamente nel browser.</strong><br>
  Niente da installare, nessun file caricato su un server, funziona anche offline.
</p>

<p align="center">
  <a href="https://teo666.github.io/pdfrs-app/"><strong>▶ Provalo subito</strong></a>
  &nbsp;·&nbsp;
  <a href="../../releases/latest">Estensione per Chrome, Edge e Firefox</a>
  &nbsp;·&nbsp;
  <a href="#sviluppo">Sviluppo</a>
</p>

<p align="center">
  <img src="docs/screenshot.png" alt="pdfrs con un datasheet aperto, due pagine selezionate e il pannello Firma" width="900">
</p>

<p align="center">
  <img src="docs/screenshot-dark.png" alt="La griglia delle pagine con il tema scuro" width="445">
  &nbsp;
  <img src="docs/screenshot-viewer.png" alt="Una pagina aperta al 100% nel visualizzatore" width="445">
</p>

<p align="center"><sub>Screenshot generati con <code>node scripts/make-screenshots.mjs documento.pdf</code>.</sub></p>

## Perché pdfrs

- **I file restano sul tuo computer.** Ogni operazione la fa un motore scritto in Rust e compilato in WebAssembly, dentro la pagina. Non c'è un server che riceve i PDF, non ci sono account né tracciamento.
- **Niente da installare.** Basta aprire la pagina. Se vuoi, c'è anche l'estensione per il browser.
- **Funziona offline.** Dopo la prima visita l'app resta nel browser e si apre anche senza rete. L'estensione funziona offline da subito.
- **Veloce anche con documenti grandi.** Le miniature si generano in parallelo su un pool di Web Worker, solo quando entrano nello schermo, e la griglia resta fluida anche con migliaia di pagine.
- **In cinque lingue**: italiano, inglese, spagnolo, tedesco, francese. Tema chiaro, scuro o automatico.

## Cosa fa

**Pagine**
- Apre più PDF e JPEG, scelti dal pulsante o trascinati in qualsiasi punto della finestra.
- Ruota, elimina e riordina le pagine trascinandole.
- Selezione con clic, ⇧+clic e ⌘/Ctrl+A, poi operazioni su tutto il gruppo.
- Estrae pagine in un nuovo documento.
- Duplica una pagina o un blocco di pagine consecutive: le copie vanno subito dopo, con le rotazioni e le firme che avevano.
- Sposta o copia pagine tra documenti trascinandole sul loro nome.
- Inserisce le pagine di un altro file, o una pagina bianca della misura di quella accanto.
- Una foto diventa una pagina A4, Letter o delle sue misure, con il margine che scegli.

**Testo**
- **Cerca nel testo** (⌘F / Ctrl+F): conta le occorrenze, le evidenzia sulle miniature e nella pagina aperta; Invio e ⇧Invio (o F3 e ⇧F3) passano alla successiva e alla precedente aprendo la pagina. Maiuscole e parole intere a richiesta; accenti, legature e parole spezzate a fine riga non contano.
- Nella pagina aperta il testo si **seleziona** col mouse e si **copia** (⌘C), come in un lettore PDF.
- **Oscura** davvero: segni le aree trascinando sulla pagina, oppure tutte le occorrenze di una ricerca con un clic dalla barra di ricerca; dopo una conferma il testo, le immagini e i disegni sotto le aree escono dal file e restano rettangoli neri. Il risultato dice cosa è stato tolto, gli avvisi del motore e se il testo cercato si trova ancora (deve dare 0). Finché non salvi, Annulla lo riporta; i segni non ancora applicati si applicano comunque quando salvi o scarichi.

**Strumenti**
- **Firma**: disegnata con mouse o dito, oppure caricata da un'immagine (lo sfondo bianco diventa trasparente). Si sposta, si ridimensiona, si ruota, e si può mettere uguale su tutte le pagine.
- **Immagine e testo** sopra le pagine. Il testo è vero, selezionabile e ricercabile nel PDF, scritto con i font standard.
- **Numeri di pagina**, intestazioni e piè di pagina: «Pagina 3 di 12», la data o un testo libero, in alto o in basso, su tutte le pagine o su quelle scelte.
- **Moduli PDF**: i campi si compilano direttamente sulla pagina aperta (testo, caselle, scelte, menu ed elenchi, nel loro font), con Tab che passa al campo successivo anche sulle pagine dopo; il pannello li elenca con il valore, segna gli obbligatori ancora vuoti e quelli modificati (ognuno si riporta al valore del file), li evidenzia sulle miniature, li svuota tutti o appiattisce il modulo nelle pagine. Avvisa per i moduli XFA, le firme digitali, i calcoli automatici e i file che non permettono di compilare. Le miniature dicono quanti campi ha ogni pagina. I valori si scrivono nel PDF con le altre modifiche.
- **Filigrana**: «BOZZA», «RISERVATO» o quello che vuoi su tutte le pagine o su quelle scelte, adattata alla pagina o della dimensione che vuoi, inclinata, trasparente, sopra o sotto il contenuto.
- **Ritaglia** le pagine: a mano, trascinando i lati di un riquadro sulla pagina (su questa, sulle selezionate o su tutte), oppure togliendo in automatico i margini bianchi, anche dalle scansioni, con lo stesso riquadro per tutte le pagine se vuoi che restino della stessa misura. Quello che resta fuori non sparisce dal file: «Ripristina» mostra di nuovo la pagina intera.
- **Unisci** più documenti; **dividi** ogni N pagine o per intervalli.
- **N per foglio** e **libretto** da stampare fronte e retro.
- **Confronta** due documenti aperti, per esempio due versioni dello stesso: le pagine affiancate e allineate, ognuna uguale, modificata, aggiunta o tolta, con le zone cambiate riquadrate; un riepilogo in alto, N e P per passare da una differenza all'altra, Esc per tornare alle pagine. Si confrontano i documenti come sono stati aperti o applicati l'ultima volta: le modifiche in sospeso restano fuori, e lo si dice.
- **Indice** del PDF: lo vedi e lo modifichi (aggiungi, rinomini, sposti e togli voci), e non si perde quando riordini le pagine o le sposti in un altro documento.
- **Immagini** già presenti nel PDF: le vedi dove sono, le sposti e le ridimensioni trascinandole, le togli, le scarichi o ne sostituisci una con un’altra figura, in tutte le pagine in cui compare.
- **Alleggerisci** il file: una copia più leggera del documento com'è adesso. «Senza perdita» toglie miniature e dati privati, tiene una volta sola font e immagini uguali e comprime tutto; tre livelli in più ricomprimono anche le immagini. A richiesta toglie anche i metadati XMP. Il risultato dice la dimensione prima e dopo, quanto vengono da immagini e struttura, i font incorporati interi, e avvisa se il file era firmato (nella copia le firme non valgono più); un file con limitazioni le mantiene.
- **Proteggi** con password (AES-256) e sblocca.
- **Proprietà**: titolo, autore, date…
- **Cronologia** di ogni modifica, con annulla e ripeti (⌘Z / ⇧⌘Z), anche dopo aver applicato.

Le modifiche restano in sospeso finché non le applichi, salvi o scarichi il PDF.

**Salvare e «Apri con»**
- **Salva** (⌘S / Ctrl+S) scrive sul file da cui hai aperto il PDF, con tutte le modifiche; **Salva come…** (⇧⌘S / Ctrl+Maiusc+S) lo scrive in un file che scegli, e da lì «Salva» scrive in quello. Un documento creato dall'app (un'unione, una parte, una copia protetta…) o nato da una foto chiede la prima volta dove salvarlo.
- Un pallino accanto al nome e «non salvato» sotto il titolo dicono quali documenti hanno modifiche non ancora salvate; chiudendo la scheda il browser chiede conferma.
- Con l'app installata (Chrome, Edge), «Apri con → pdfrs» dal Finder o da Esplora risorse apre PDF e JPEG direttamente nell'app, nella finestra già aperta.
- Salva, Salva come e «Apri con» usano la File System Access API, che c'è in Chrome, Edge e negli altri Chromium sul computer. In Firefox, Safari e sui telefoni al loro posto c'è **Scarica**, che salva una copia nei download (⌘S scarica).

## Estensione per il browser

L'estensione apre l'editor in una scheda, con tutta l'app dentro. Non chiede permessi e funziona senza rete.

Gli zip di ogni versione sono nelle [release](../../releases/latest): `pdfrs-chrome-*.zip` per Chrome, Edge, Brave e gli altri Chromium, `pdfrs-firefox-*.zip` per Firefox. Come caricarla e pubblicarla negli store: [`extension/README.md`](extension/README.md).

Nelle release c'è anche `pdfrs-web-*.zip`, l'app compilata da mettere su un qualsiasi server web statico, in qualsiasi cartella. Non si apre facendo doppio clic su `index.html`: il browser carica WebAssembly e worker solo da un server.

## Come è fatta

L'app è scritta in Vue 3 con Tailwind CSS v4. Il motore, [pdfrs](https://github.com/teo666/pdfrs), sta nel suo repository ed è pubblicato su npm come [`pdfrs.js`](https://www.npmjs.com/package/pdfrs.js).

L'app non chiama mai il wasm direttamente. Passa da **`pdfrs-editor`**, un pacchetto TypeScript senza dipendenze da framework che sta nel repo pdfrs (`packages/pdfrs-editor`). Contiene:
- il modello `PdfEditor` / `PdfDocument`, con modifiche in sospeso, annulla/ripeti e cache delle anteprime;
- il client verso il Web Worker in cui gira il wasm;
- il pool di worker per le anteprime.

Il modulo wasm viene compilato una volta sola e condiviso da tutti i worker.

| Percorso | Ruolo |
| --- | --- |
| `src/stores/editor/` | Store Pinia, in moduli (`index.ts` li mette insieme). Tiene una copia reattiva dello stato del modello, che non è reattivo, e raggruppa per frame le richieste di miniature; `saving.ts` salva sul file aperto, con «Salva come…» o scaricando; `search.ts` cerca nel testo del documento attivo; `redaction.ts` segna e oscura le aree; `compare.ts` confronta due documenti; `forms.ts` legge e compila il modulo |
| `src/views/EditorView.vue` | Layout, scorciatoie da tastiera, file trascinati sulla finestra o aperti con l'app installata, avviso alla chiusura |
| `src/lib/fileAccess.ts` | File System Access API: aprire con un handle, chiedere il permesso, scrivere sul file. `src/types/file-system-access.d.ts` ne dà i tipi |
| `src/components/ToolRail.vue`, `ToolPanel.vue` | Colonna degli strumenti a destra e il loro pannello (`SignTool`, `ImageTool`, `TextTool`, `WatermarkTool`, `PageNumbersTool`, `FormTool`, `CropTool`, `RedactTool`, `MergeTool`, `SplitTool`, `NupTool`, `BookletTool`, `CompareTool`, `OutlineTool`, `ImagesTool`, `LightenTool`, `ProtectTool`, `PropertiesTool`, `HistoryTool`) |
| `src/components/` | `PageGrid` (griglia e riordino; il commento in testa spiega i vincoli di prestazioni), `PageCard`, `PageViewer` (con i livelli sulla pagina: `SearchHighlights`, `TextSelectLayer`, `FormLayer`, `AnnotationLayer`, `ImageLayer`, `RedactLayer`, `CropLayer`), `CompareView` (al posto della griglia mentre si confrontano due documenti, con `CompareRow`), `SearchBar`, `RedactConfirm`, `DocumentList`, `DocumentToolbar`, `EmptyState`… |
| `src/components/TextStamp.vue` | Il testo disegnato in SVG con le stesse metriche del motore, così l'anteprima corrisponde al PDF |
| `src/lib/` | Funzioni pure: riconoscimento dei file dai primi byte, divisione (`split.ts`), impaginazione (`imposition.ts`), date PDF, etichette della cronologia |
| `src/assets/main.css` | Token di design per Tailwind (`@theme`). Il tema scuro ridefinisce solo le variabili su `<html data-theme="dark">` |
| `src/composables/useTheme.ts`, `public/theme-boot.js` | Tema automatico, chiaro o scuro, ricordato. `theme-boot.js` lo applica prima del primo disegno |
| `src/i18n/` | vue-i18n. L'italiano (`locales/it`) è la fonte, le altre quattro lingue hanno le stesse chiavi; un test controlla chiavi, segnaposto e plurali |
| `src/serviceWorker.ts`, `vite.config.ts` | Il service worker per l'uso offline. Lo genera la build (`sw.js`), con l'elenco dei file da tenere |
| `index.html`, `public/`, `vite.config.ts` | Tag per motori di ricerca e condivisione (Open Graph, Twitter, JSON-LD), favicon, manifest; la build aggiunge `robots.txt`, `sitemap.xml` e `404.html`. Icone e immagine di anteprima si rigenerano con `node scripts/make-web-icons.mjs` |
| `extension/`, `scripts/build-extension.mjs` | L'estensione per Chrome/Edge e Firefox: vedi [`extension/README.md`](extension/README.md) |
| `.github/` | Pubblicazione su GitHub Pages e release (vedi sotto) |

## Sviluppo

Si usa **pnpm**. Il repo pdfrs deve stare nella stessa cartella di questo (`../pdfrs`): `pdfrs-editor` è collegato con `link:`, e a sua volta usa il pacchetto wasm da `../pdfrs/pkg-npm`.

```sh
# una volta, e ogni volta che cambia il codice Rust: build del wasm in ../pdfrs/pkg-npm
(cd ../pdfrs && ./scripts/build-npm-package.sh)
(cd ../pdfrs/packages/pdfrs-editor && pnpm install)

pnpm install
pnpm dev          # http://localhost:5173
```

I pacchetti collegati vengono serviti come sorgente, senza pre-bundling. Dopo una nuova build del wasm basta ricaricare la pagina.

```sh
pnpm test:unit         # Vitest: store (con un finto pdfrs-editor) e funzioni pure
pnpm test:e2e          # Playwright sul wasm vero; compila e prova anche estensione e sito offline
pnpm type-check
pnpm lint
pnpm build
pnpm build:extension   # l'estensione, in dist-extension/
```

Gli e2e girano su Chromium, Firefox e WebKit (in CI uno per job); da soli: `pnpm test:e2e --project=firefox`. Estensione e sito offline si provano solo su Chromium. La prima volta Playwright ha bisogno dei browser: `pnpm exec playwright install chromium firefox webkit`.

Dopo `pnpm build-only`, `node scripts/check-size.mjs` confronta JavaScript e CSS di `dist/assets` con `size-budget.json` (lo fa anche la CI): un limite si alza apposta, nel commit che fa crescere l'app, dicendo perché.

Gli e2e prendono `test` da `e2e/fixtures.ts`, che toglie dalla pagina i picker della File System Access API: Playwright non sa guidare i dialoghi nativi, quindi i test aprono con l'`<input>` e salvano scaricando. `e2e/save.spec.ts` li rimette con `test.use({ fileSystemAccess: true })` e un finto file system nella pagina.

Per aggiungere un testo: mettilo in `src/i18n/locales/it/<area>.ts` e nelle stesse chiavi delle altre quattro lingue. Il type-check segnala la chiave mancante, il test delle lingue segnaposto e plurali diversi. I test girano in italiano.

## Pubblicazione

**Sito, su GitHub Pages** (`.github/workflows/pages.yml`). A ogni push su `main` il workflow:
1. compila il motore dal repository pdfrs (da `main`, oppure dal branch scelto lanciandolo a mano);
2. esegue i test unitari;
3. compila l'app sotto il percorso di Pages e la pubblica.

Prima volta: *Settings → Pages → Source: GitHub Actions*.

**Release** (`.github/workflows/release.yml`). Aggiorna `version` in `package.json`: è anche la versione delle estensioni. Fai il commit, poi:

```sh
git tag v0.1.0
git push origin v0.1.0
```

Il workflow crea la release con le note generate dai commit e quattro zip:
- le due estensioni (Chrome e Firefox);
- l'app per il web;
- il sorgente dei due repository, con `BUILD.md`, che AMO chiede per rifare la build.

Il tag deve corrispondere alla versione in `package.json`. Il motore si compila dalla versione di pdfrs scritta in `package.json` (`pdfrs.ref`). Lanciato a mano, il workflow compila gli stessi zip come artefatti, senza release.

Pubblicare le estensioni negli store: [`store/README.md`](store/README.md).

## Licenza

MIT, vedi [LICENSE](LICENSE). Il motore pdfrs è MIT o Apache-2.0.

## Ringraziamenti

pdfrs si regge su molti progetti open source, primi fra tutti [lopdf](https://github.com/J-F-Liu/lopdf), [hayro](https://github.com/LaurenzV/hayro), [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen), [Vue](https://vuejs.org) e [Vite](https://vite.dev). L'elenco completo, con licenze, è in [ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md).
