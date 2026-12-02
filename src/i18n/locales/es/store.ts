/** Spanish messages: store. */
import type { Messages } from '../it'

export default {
  /** What went wrong, as the error bar shows it. */
  errors: {
    notPdfOrJpeg: '{name}: no es un PDF ni una imagen JPEG',
    insertProtected:
      '{name} está protegido con contraseña: ábrelo y desbloquéalo, luego inserta la copia desbloqueada',
    noDocument: 'ningún documento',
    noActiveDocument: 'ningún documento activo',
    emptyDocument:
      'el documento quedaría vacío: deshaz al menos una eliminación antes de confirmar',
    wrongPassword: 'contraseña incorrecta',
    jpegColorSpace: 'espacio de color JPEG no admitido: {space} (admitidos: RGB, escala de grises)',
    invalidJpeg: 'no es un JPEG válido: {detail}',
    imageDecode: 'no se puede decodificar la imagen',
    imageDraw: 'no se puede dibujar la imagen',
    cannotWrite: 'No se pudo escribir en «{name}»: el archivo no se ha guardado',
  },
  /** What just happened, as the notice at the bottom says it. */
  notices: {
    merged: 'Se han unido {n} documentos: los originales siguen abiertos',
    inserted: 'Se ha insertado 1 página | Se han insertado {n} páginas',
    watermarked: 'Marca de agua añadida a 1 página | Marca de agua añadida a {n} páginas',
    pageLabels: 'Números añadidos a 1 página | Números añadidos a {n} páginas',
    blankPage: 'Página en blanco insertada en la posición {position}',
    duplicated: 'Página duplicada | {n} páginas duplicadas',
    moved: 'Se ha movido 1 página a «{target}» | Se han movido {n} páginas a «{target}»',
    copied: 'Se ha copiado 1 página a «{target}» | Se han copiado {n} páginas a «{target}»',
    created: 'Se ha creado «{name}»: el original queda como estaba',
    split: 'Se ha creado 1 documento | Se han creado {n} documentos: el original queda como estaba',
    extracted: '1 página en «{name}» | {n} páginas en «{name}»',
    protected: 'Se ha creado «{name}», protegido con contraseña: el original queda como estaba',
    unlocked: 'Se ha creado «{name}», sin contraseña',
    imageReplaced: 'Imagen sustituida | Imagen sustituida en {n} páginas',
    /** `before`/`after`: the file's size, formatted. */
    cropped: 'Recortada 1 página | Recortadas {n} páginas',
    nothingToCrop: 'No hay márgenes blancos que quitar',
    uncropped: '1 página entera de nuevo | {n} páginas enteras de nuevo',
    saved: 'Guardado en «{name}»',
    flattened: 'Formulario aplanado: 1 campo dibujado en la página | Formulario aplanado: {n} campos dibujados en las páginas',
    lightened: 'Se ha creado «{name}»: de {before} a {after} (−{percent} %)',
    nothingToLighten: 'El archivo no se aligera: queda como está',
    redactionMarked: 'Marcada 1 área para tachar | Marcadas {n} áreas para tachar',
  },
  /** The buttons on the notices. */
  actions: {
    open: 'Abrir',
    backToOriginal: 'Volver al original',
    backToProtected: 'Volver al protegido',
    saveAs: 'Guardar como…',
  },
  /** Names given to the documents and files the app makes. */
  names: {
    merged: 'Unión de {n} documentos.pdf',
    nup: '{base} ({n} por hoja).pdf',
    booklet: '{base} (cuadernillo).pdf',
    part: '{base} (parte {index} de {total}).pdf',
    extracted: '{base} (extracto).pdf',
    protected: '{base} (protegido).pdf',
    unlocked: '{base} (desbloqueado).pdf',
    lightened: '{base} (aligerado).pdf',
    image: '{base} - imagen {n}.{extension}',
    signature: 'Firma {n}',
  },
  /** Adding signatures and images to the library. */
  library: {
    whiteBackground: 'El fondo blanco de la imagen se ha vuelto transparente.',
    unreadable: 'Imagen ilegible: {reason}',
  },
} satisfies Messages['store']
