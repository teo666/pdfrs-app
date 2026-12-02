import type { Messages } from '../it'

/** German messages: store. */
export default {
  /** What went wrong, as the error bar shows it. */
  errors: {
    notPdfOrJpeg: '{name}: weder ein PDF noch ein JPEG-Bild',
    insertProtected:
      '{name} ist passwortgeschützt: öffne und entsperre es, dann füge die entsperrte Kopie ein',
    noDocument: 'kein Dokument',
    noActiveDocument: 'kein aktives Dokument',
    emptyDocument:
      'das Dokument wäre leer: mach vor dem Bestätigen mindestens eine Löschung rückgängig',
    wrongPassword: 'falsches Passwort',
    jpegColorSpace: 'JPEG-Farbraum nicht unterstützt: {space} (unterstützt: RGB, Graustufen)',
    invalidJpeg: 'kein gültiges JPEG: {detail}',
    imageDecode: 'das Bild kann nicht dekodiert werden',
    imageDraw: 'das Bild kann nicht gezeichnet werden',
    cannotWrite: '„{name}“ konnte nicht geschrieben werden: die Datei wurde nicht gespeichert',
  },
  /** What just happened, as the notice at the bottom says it. */
  notices: {
    merged: '{n} Dokumente verbunden: die Originale bleiben geöffnet',
    inserted: '1 Seite eingefügt | {n} Seiten eingefügt',
    watermarked: 'Wasserzeichen auf 1 Seite gesetzt | Wasserzeichen auf {n} Seiten gesetzt',
    pageLabels: 'Zahlen auf 1 Seite gesetzt | Zahlen auf {n} Seiten gesetzt',
    blankPage: 'Leere Seite an Position {position} eingefügt',
    duplicated: 'Seite dupliziert | {n} Seiten dupliziert',
    moved: '1 Seite nach „{target}“ verschoben | {n} Seiten nach „{target}“ verschoben',
    copied: '1 Seite nach „{target}“ kopiert | {n} Seiten nach „{target}“ kopiert',
    created: '„{name}“ erstellt: das Original bleibt unverändert',
    split: '1 Dokument erstellt | {n} Dokumente erstellt: das Original bleibt unverändert',
    extracted: '1 Seite in „{name}“ | {n} Seiten in „{name}“',
    protected: '„{name}“ erstellt, passwortgeschützt: das Original bleibt unverändert',
    unlocked: '„{name}“ erstellt, ohne Passwort',
    imageReplaced: 'Bild ersetzt | Bild auf {n} Seiten ersetzt',
    /** `before`/`after`: the file's size, formatted. */
    cropped: '1 Seite zugeschnitten | {n} Seiten zugeschnitten',
    nothingToCrop: 'Keine weißen Ränder zu entfernen',
    uncropped: '1 Seite wieder ganz | {n} Seiten wieder ganz',
    saved: 'In „{name}“ gespeichert',
    flattened: 'Formular reduziert: 1 Feld in die Seite gezeichnet | Formular reduziert: {n} Felder in die Seiten gezeichnet',
    lightened: '„{name}“ erstellt: von {before} auf {after} (−{percent} %)',
    nothingToLighten: 'Die Datei wird nicht kleiner: Sie bleibt, wie sie ist',
    redactionMarked: '1 Bereich zum Schwärzen markiert | {n} Bereiche zum Schwärzen markiert',
  },
  /** The buttons on the notices. */
  actions: {
    open: 'Öffnen',
    backToOriginal: 'Zurück zum Original',
    backToProtected: 'Zurück zum geschützten',
    saveAs: 'Speichern unter…',
  },
  /** Names given to the documents and files the app makes. */
  names: {
    merged: '{n} Dokumente verbunden.pdf',
    nup: '{base} ({n} pro Blatt).pdf',
    booklet: '{base} (Broschüre).pdf',
    part: '{base} (Teil {index} von {total}).pdf',
    extracted: '{base} (Auszug).pdf',
    protected: '{base} (geschützt).pdf',
    unlocked: '{base} (entsperrt).pdf',
    lightened: '{base} (verkleinert).pdf',
    image: '{base} - Bild {n}.{extension}',
    signature: 'Unterschrift {n}',
  },
  /** Adding signatures and images to the library. */
  library: {
    whiteBackground: 'Der weiße Hintergrund des Bildes wurde transparent gemacht.',
    unreadable: 'Bild nicht lesbar: {reason}',
  },
} satisfies Messages['store']
