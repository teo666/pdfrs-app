/** Spanish messages: tools. */
import type { Messages } from '../it'

export default {
  /** Shared by several tools. */
  common: {
    pages: '1 página | {n} páginas',
    placeOnPage: 'Poner en la página {page}',
    placeNamedOnPage: 'Poner «{name}» en la página {page}',
    removeFromLibrary: 'Quitar «{name}» de la biblioteca',
    removeFromLibraryHint:
      'Quitar de la biblioteca (se queda en las páginas donde ya la has puesto)',
    uploadImage: 'Subir una imagen',
    /** `items` is e.g. "2 firmas", `pages` e.g. "1 página". */
    placed: '{items} en {pages}: pasan al PDF cuando aplicas los cambios o lo descargas.',
    borders: 'Borde alrededor de cada página',
    margin: 'Margen (mm)',
  },

  rail: {
    navLabel: 'Herramientas',
    sign: { label: 'Firmar', hint: 'Firmar: dibuja o sube una firma y ponla en las páginas' },
    image: { label: 'Imagen', hint: 'Imagen: un logotipo, un sello o una foto sobre las páginas' },
    text: {
      label: 'Texto',
      hint: 'Texto: escribe sobre las páginas, con texto real y seleccionable',
    },
    watermark: { label: 'Marca de agua', hint: 'Marca de agua: un texto, como «BORRADOR», en todas las páginas o en las seleccionadas' },
    pageNumbers: { label: 'Números', hint: 'Números de página, encabezados y pies de página' },
    form: { label: 'Formularios', hint: 'Formularios PDF: rellena los campos, vacíalos o aplánalos' },
    crop: { label: 'Recortar', hint: 'Recorta las páginas: a mano, o quitando los márgenes blancos' },
    redact: {
      label: 'Tachar',
      hint: 'Tachar: quita del archivo el texto y las imágenes bajo las áreas que marques, incluso todas las coincidencias de una búsqueda',
    },
    merge: { label: 'Unir', hint: 'Unir varios documentos en uno' },
    split: { label: 'Dividir', hint: 'Dividir el documento en varias partes' },
    nup: {
      label: 'N por hoja',
      hint: 'Varias páginas en cada hoja, para imprimir con menos papel',
    },
    booklet: {
      label: 'Cuadernillo',
      hint: 'Cuadernillo para imprimir a doble cara y doblar por la mitad',
    },
    compare: {
      label: 'Comparar',
      hint: 'Compara dos documentos abiertos: páginas una al lado de otra, diferencias resaltadas',
    },
    outline: {
      label: 'Índice',
      hint: 'Índice del documento: los marcadores, para ir a las páginas',
    },
    images: {
      label: 'Imágenes',
      hint: 'Las imágenes que ya están en el PDF: velas, descárgalas, sustitúyelas, quítalas o aligéralas',
    },
    lighten: {
      label: 'Aligerar',
      hint: 'Aligerar: una copia más ligera, sin pérdida o con las imágenes recomprimidas',
    },
    protect: {
      label: 'Proteger',
      hint: 'Proteger con contraseña: una copia que solo se abre con la contraseña',
    },
    properties: {
      label: 'Propiedades',
      hint: 'Propiedades del documento: título, autor, asunto, palabras clave',
    },
    history: { label: 'Historial', hint: 'Historial de cambios: vuelve a cualquier paso' },
  },

  panel: {
    titles: {
      sign: 'Firmar',
      image: 'Imagen',
      text: 'Texto',
      merge: 'Unir documentos',
      split: 'Dividir documento',
      nup: 'Varias páginas por hoja',
      booklet: 'Cuadernillo',
      compare: 'Comparar dos documentos',
      protect: 'Proteger con contraseña',
      properties: 'Propiedades del documento',
      images: 'Imágenes del documento',
      lighten: 'Aligerar el archivo',
      history: 'Historial de cambios',
      outline: 'Índice del documento',
      watermark: 'Marca de agua',
      pageNumbers: 'Números de página',
      form: 'Formulario PDF',
      crop: 'Recortar las páginas',
      redact: 'Tachar partes del documento',
    },
    close: 'Cerrar el panel',
    locked: '«{name}» está protegido con contraseña: desbloquéalo para usar esta herramienta.',
  },

  scope: {
    /** `target` is one of the two below, shown in bold. */
    appliesTo: 'Se aplica {target}',
    selected: 'a la página seleccionada | a las {n} páginas seleccionadas',
    all: 'a la única página | a todas las {n} páginas',
    hint: '(selecciona algunas páginas para usar solo esas)',
  },

  sign: {
    intro:
      'Dibuja o sube tu firma y luego ponla en una página: la página se abre en grande, donde puedes moverla, cambiar su tamaño, girarla y, si quieres, ponerla igual en todas las páginas.',
    noDocument: 'Abre un documento para firmarlo.',
    yours: 'Tus firmas',
    draw: 'Dibujar una firma',
    placedCount: '1 firma | {n} firmas',
    privacy:
      'Las firmas solo se quedan en esta pestaña del navegador y no se guardan en ningún sitio.',
  },

  image: {
    intro:
      'Un logotipo, un sello o una foto sobre las páginas: súbela y luego ponla en una página. La página se abre en grande, donde puedes moverla, cambiar su tamaño, girarla y, si quieres, ponerla igual en todas las páginas.',
    noDocument: 'Abre un documento para insertar imágenes.',
    yours: 'Tus imágenes',
    formats:
      'PNG, JPEG, WebP o GIF. La transparencia de los PNG se conserva; las imágenes de más de 1600 píxeles se reducen.',
    placedCount: '1 imagen | {n} imágenes',
  },

  pageNumbers: {
    intro: 'Números de página, un encabezado o un pie de página, iguales en todas las páginas o en las seleccionadas. Los números siguen el orden en que ves las páginas, sin las que se van a eliminar. Entran en el documento al momento; se quitan con Deshacer.',
    noDocument: 'Abre un documento para numerar sus páginas.',
    text: 'Texto',
    presets: {
      number: '1, 2, 3…',
      pageOf: 'Página 1 de 12',
      slash: '1 / 12',
      custom: 'Personalizado',
    },
    pageOfTemplate: 'Página {\'{\'}n{\'}\'} de {\'{\'}total{\'}\'}',
    customDefault: 'Documento confidencial · {\'{\'}date{\'}\'}',
    customLabel: 'Texto personalizado',
    tokens: '{\'{\'}n{\'}\'} es el número de la página, {\'{\'}total{\'}\'} cuántas hay, {\'{\'}date{\'}\'} la fecha de hoy.',
    position: 'Posición',
    positions: {
      'top-left': 'Arriba a la izquierda',
      'top-center': 'Arriba en el centro',
      'top-right': 'Arriba a la derecha',
      'bottom-left': 'Abajo a la izquierda',
      'bottom-center': 'Abajo en el centro',
      'bottom-right': 'Abajo a la derecha',
    },
    size: 'Cuerpo (pt)',
    margin: 'Margen (mm)',
    start: 'Primer número',
    skipFirst: 'Saltar la primera página (cuenta, pero queda sin número)',
    preview: 'Vista previa en la primera página',
    submit: 'Aplicar',
  },
  form: {
    intro:
      'Los campos del formulario del documento. Haz clic en un campo para rellenarlo en la página; Tab pasa al siguiente, también en las otras páginas.',
    noDocument: 'Abre un documento para rellenar su formulario.',
    reading: 'Leyendo el formulario…',
    none: 'Este documento no tiene campos que rellenar.',
    xfaDynamic:
      'Es un formulario XFA dinámico: sus campos no son campos PDF y aquí no se pueden rellenar.',
    warnings: 'Avisos sobre el formulario',
    restricted: 'Las restricciones del archivo no permiten rellenar el formulario.',
    signed: 'El documento tiene una firma digital: cualquier cambio hace que deje de ser válida.',
    xfaHybrid:
      'El formulario tiene también una parte XFA: al aplicar los valores se quita, porque los lectores XFA los ignorarían.',
    scripts: 'Algunos campos tienen acciones o cálculos automáticos: aquí no se ejecutan.',
    count: '1 campo | {n} campos',
    missing: '1 obligatorio por rellenar | {n} obligatorios por rellenar',
    pending: '1 modificado | {n} modificados',
    highlight: 'Resaltar los campos en las páginas',
    list: 'Campos del formulario',
    required: 'Obligatorio',
    readOnly: 'Solo lectura',
    empty: 'vacío',
    checked: 'marcado',
    page: 'página {page}',
    goTo: 'Rellenar en la página {page}',
    reset: 'Devolver «{name}» al valor del archivo',
    kinds: {
      text: 'Texto',
      checkbox: 'Casilla',
      radio: 'Opción',
      combo: 'Menú',
      list: 'Lista',
      button: 'Botón',
      signature: 'Firma',
    },
    applyNote: 'Los valores se escriben en el PDF al aplicar los cambios, guardar o descargar.',
    clear: 'Vaciar todos los campos',
    flattenHint:
      'Aplanar dibuja los campos en las páginas tal como están, valores incluidos: ya no se podrán modificar. Se puede deshacer.',
    flatten: 'Aplanar el formulario',
  },
  crop: {
    intro:
      'El recorte deja ver solo una parte de la página. Se aplica al momento, y Deshacer lo quita; lo que queda fuera sigue en el archivo, y «Restablecer» vuelve a mostrar la página entera.',
    noDocument: 'Abre un documento para recortar sus páginas.',
    manual: 'A mano',
    manualHint: 'La página se abre con un recuadro: arrastra lados y esquinas, luego Aplicar (Intro).',
    manualButton: 'Recortar a mano',
    margins: 'Márgenes blancos',
    marginsHint: 'Encuentra el contenido de cada página y corta el blanco alrededor, también en los escaneos.',
    padding: 'Margen que dejar (mm)',
    uniform: 'El mismo recuadro para todas las páginas',
    uniformHint: 'Todas las páginas quedan del mismo tamaño: útil para libros y folletos.',
    removeMargins: 'Quitar los márgenes blancos',
    cropped: '1 página recortada | {n} páginas recortadas',
    reset: 'Restablecer las páginas enteras',
  },

  redact: {
    intro:
      'Tachar quita del archivo el texto, las imágenes y los dibujos bajo las áreas marcadas, y los cubre de negro: no es un rectángulo puesto encima. Primero se marcan las áreas, luego se tachan todas a la vez.',
    noDocument: 'Abre un documento para tachar partes de él.',
    mark: 'Marca las áreas',
    markHint: 'Se abre la página: arrastra sobre las partes que quieras tachar.',
    draw: 'Marcar en la página',
    fromSearch:
      'O busca un texto y marca todas sus coincidencias con el botón «Tachar todas las coincidencias» de la barra de búsqueda.',
    search: 'Buscar en el texto',
    marked: '1 área marcada | {n} áreas marcadas',
    none: 'Ninguna área marcada.',
    list: 'Áreas que tachar',
    item: 'Página {page}',
    show: 'Mostrar la página {page}',
    remove: 'Quitar la marca de la página {page}',
    pendingNote:
      'Las áreas marcadas y aún no tachadas se tachan igualmente al aplicar los cambios, guardar o descargar.',
    apply: 'Tachar 1 área… | Tachar {n} áreas…',
    confirm: {
      title: '¿Tachar definitivamente?',
      what: 'El texto, las imágenes y los dibujos bajo el área marcada se quitan del archivo y se cubren de negro. | El texto, las imágenes y los dibujos bajo las {areas} áreas marcadas se quitan del archivo y se cubren de negro.',
      final: 'Hasta que guardes puedes deshacerlo; en el archivo guardado ya no se podrá recuperar.',
      cancel: 'Cancelar',
      apply: 'Tachar',
    },
    result: {
      title: 'Resultado del tachado',
      done: 'Tachada 1 área (páginas: {pages}) | Tachadas {areas} áreas (páginas: {pages})',
      glyphs: '1 carácter quitado | {n} caracteres quitados',
      images: '1 imagen reescrita | {n} imágenes reescritas',
      paths: '1 dibujo quitado | {n} dibujos quitados',
      annotations: '1 anotación quitada | {n} anotaciones quitadas',
      remaining:
        '«{query}»: no queda ninguna coincidencia | «{query}»: aún 1 coincidencia | «{query}»: aún {n} coincidencias',
      warnings: 'Avisos',
      onPages: '(páginas {pages})',
      undo: 'Deshacer (⌘Z) lo devuelve como estaba, hasta que guardes.',
    },
    /** What the engine couldn't do exactly (RedactReport.warnings). */
    warnings: {
      type3: 'Fuente Type 3: los recuadros de los caracteres son aproximados.',
      unknownCMap:
        'Codificación de caracteres desconocida: se ha quitado todo el texto de la operación que tocaba el área.',
      vertical: 'Texto vertical: los recuadros de los caracteres son aproximados.',
      clipText: 'Texto usado como recorte: revisa la página.',
      partialPaths: 'Algunos dibujos tocan el área solo en parte: se quedan, cubiertos por el recuadro negro.',
      imageDecode: 'No se ha podido leer una imagen: se ha sustituido entera.',
      formDepth: 'Contenido anidado demasiado profundo: una parte no se ha revisado.',
      noFontSize: 'Texto sin tamaño de fuente: recuadros aproximados.',
      pattern: 'No se ha revisado el contenido de un motivo de relleno.',
      other: 'Aviso del motor: {kind}.',
    },
  },
  watermark: {
    intro: 'Un texto repetido en las páginas, como «BORRADOR» o «CONFIDENCIAL». O una imagen, como un logotipo, con su transparencia. Entra en el documento al momento y las miniaturas lo muestran tal cual; se quita con Deshacer o desde el Historial.',
    noDocument: 'Abre un documento para ponerle una marca de agua.',
    kind: 'Marca de agua',
    kinds: { text: 'Texto', image: 'Imagen' },
    chooseImage: 'Elegir una imagen',
    changeImage: 'Cambiar imagen',
    sizeShare: '% del ancho',
    shareLabel: 'Ancho respecto a la página',
    defaultText: 'BORRADOR',
    size: 'Tamaño',
    sizeFit: 'Ajustar a la página',
    sizePoints: 'Fijo',
    sizeLabel: 'Tamaño en puntos',
    angle: 'Inclinación',
    angles: {
      rising: 'En diagonal, hacia arriba',
      horizontal: 'Horizontal',
      falling: 'En diagonal, hacia abajo',
      vertical: 'Vertical',
    },
    opacity: 'Opacidad',
    position: 'Posición',
    positions: {
      top: 'Arriba',
      center: 'En el centro',
      bottom: 'Abajo',
    },
    layer: 'Capa',
    layers: {
      over: 'Sobre el contenido',
      under: 'Bajo el contenido',
    },
    underHint: 'Bajo el contenido no tapa el texto, pero no se ve en páginas con fondo lleno, como los escaneos.',
    preview: 'Vista previa de la marca de agua en la página {page}',
    submit: 'Aplicar marca de agua',
  },

  text: {
    intro:
      'Texto real sobre las páginas, seleccionable y que se puede buscar en el PDF. Escríbelo aquí y luego ponlo en una página: la página se abre en grande, donde puedes moverlo, cambiar su tamaño, girarlo y, si quieres, ponerlo igual en todas las páginas. Con doble clic lo editas.',
    noDocument: 'Abre un documento para escribir en él.',
    preview: 'Vista previa del texto',
    placedCount: '1 texto | {n} textos',
    fonts:
      'Fuentes estándar del PDF (Helvetica, Times, Courier): no se incrusta ninguna fuente, y los caracteres son los de los idiomas de Europa occidental.',
  },

  merge: {
    intro:
      'Los documentos se unen tal como se ven ahora (con el nuevo orden, los giros, las eliminaciones y las firmas), en el orden de la lista. El resultado se abre como documento nuevo; los originales siguen abiertos.',
    picked: 'Para unir, en este orden',
    empty: 'Ningún documento: añade al menos dos de la lista de abajo.',
    moveUp: 'Subir {name}',
    moveDown: 'Bajar {name}',
    remove: 'Quitar {name} de la unión',
    others: 'Otros documentos abiertos',
    add: 'Añadir {name} a la unión',
    openMore: 'Abrir más archivos para unir',
    pickTwo: 'Elige al menos dos documentos',
    submit: 'Unir {documents} documentos ({pages} páginas)',
  },

  split: {
    intro:
      'Corta el documento en varias partes: cada una se convierte en un documento nuevo, con las páginas tal como se ven ahora. El original no cambia.',
    noDocument: 'Abre un documento para dividirlo.',
    mode: 'Cómo dividir',
    modes: {
      every: { label: 'Cada N', title: 'Partes de N páginas cada una' },
      ranges: { label: 'Intervalos', title: 'Escribe los intervalos, p. ej. 1-3, 4-8' },
      selection: { label: 'Selección', title: 'Cada página seleccionada empieza una parte nueva' },
    },
    size: 'Páginas por parte',
    sizeHint: '1 = un documento por cada página',
    ranges: 'Intervalos, uno por parte',
    rangesPlaceholder: 'p. ej. 1-3, 4-8, 9-{total}',
    rangesLabel: 'Intervalos de páginas',
    rangesHint: 'Números de página como en las miniaturas; una sola página también es una parte.',
    selectionHint:
      'Selecciona las páginas en las que debe empezar cada parte nueva: la primera parte siempre empieza en la página 1.',
    selected: 'Seleccionadas: {pages}.',
    parts: 'Partes',
    partsCount: '1 parte | {n} partes',
    part: 'Parte {number}: {range}',
    onePage: 'página {start}',
    pageRange: 'páginas {start}–{end}',
    more: '… y {count} partes más',
    missing:
      'No quedan en ninguna parte: página {pages}. | No quedan en ninguna parte: páginas {pages}.',
    deletions: 'Las páginas marcadas para eliminar se dejan fuera.',
    submit: 'Crear 1 documento | Dividir en {n} documentos',
    submitNone: 'Indica cómo dividir',
    /** Ranges typed by hand that can't be read (lib/split.ts). */
    errors: {
      notRange: '«{token}» no es un intervalo (p. ej. 1-3 o 5)',
      outOfRange: '«{token}»: el documento tiene las páginas de la 1 a la {total}',
      reversed: '«{token}»: la primera página va después de la última',
    },
  },

  nup: {
    intro:
      'Varias páginas en cada hoja, reducidas: para imprimir un documento largo con menos papel. El resultado es un documento nuevo; el original no cambia.',
    noDocument: 'Abre un documento para maquetarlo.',
    perSheet: 'Páginas por hoja',
    schema: 'Esquema de la hoja',
    gridLandscape: '{cols} × {rows}, hoja horizontal',
    gridPortrait: '{cols} × {rows}, hoja vertical',
    sheetSize: 'Tamaño de la hoja',
    native: 'Como el original',
    orientation: 'Orientación',
    orientations: {
      auto: { label: 'Automática', title: 'La que mejor aprovecha la hoja' },
      portrait: 'Vertical',
      landscape: 'Horizontal',
    },
    order: 'Orden de las páginas',
    byRows: 'Por filas',
    byColumns: 'Por columnas',
    moreOptions: 'Márgenes y otras opciones',
    spacing: 'Espacio entre páginas (mm)',
    autoRotate: 'Girar las páginas si así quedan más grandes',
    submit: 'Crear documento (1 hoja) | Crear documento ({n} hojas)',
  },

  booklet: {
    intro:
      'Un cuadernillo para imprimir a doble cara y doblar por la mitad: las páginas se reordenan para que, una vez dobladas las hojas, se lean en el orden correcto. El resultado es un documento nuevo.',
    noDocument: 'Abre un documento para hacer un cuadernillo.',
    schema: 'Esquema del cuadernillo',
    schemaCaption: 'Cara de la primera hoja: última y primera página a los lados del pliegue',
    sheetSize: 'Hojas en las que imprimir',
    /** `size` is the sheet (A4…), `half` the booklet page it makes (A5…, or one of `halves`). */
    sizeOption: '{size} horizontal → cuadernillo {half}',
    halves: {
      letter: 'media Letter',
      legal: 'media Legal',
      native: 'mitad de la hoja',
    },
    binding: 'Encuadernación',
    bindings: {
      left: { label: 'A la izquierda', title: 'Se hojea de izquierda a derecha' },
      right: {
        label: 'A la derecha',
        title: 'Para textos de derecha a izquierda (árabe, hebreo, manga)',
      },
    },
    duplex: 'Impresión',
    duplexModes: {
      bothSides: { label: 'Doble cara', title: 'Impresora con doble cara automática' },
      frontOnly: { label: 'Solo anversos', title: 'Primera pasada, sin doble cara automática' },
      backOnly: {
        label: 'Solo reversos',
        title: 'Segunda pasada: da la vuelta a las hojas e imprime estas',
      },
    },
    foldLine: 'Línea discontinua en el pliegue',
    margins: 'Márgenes',
    gutter: 'Margen en el pliegue (mm)',
    sheets: '1 hoja para doblar | {n} hojas para doblar',
    blanks:
      '1 página en blanco añadida al final, para llegar a un múltiplo de 4 | {n} páginas en blanco añadidas al final, para llegar a un múltiplo de 4',
    submit: 'Crear cuadernillo',
  },

  compare: {
    intro:
      'Compara el documento activo con otro abierto: las páginas una al lado de otra y alineadas, las zonas cambiadas resaltadas y, para cada página, si es igual, modificada, añadida o quitada.',
    noDocument: 'Abre un documento para compararlo con otro.',
    noOther: 'Abre un segundo documento (por ejemplo, otra versión del mismo) para compararlos.',
    with: 'Comparar «{name}» con',
    pending:
      'Hay cambios aún sin aplicar: la comparación los deja fuera y mira los documentos tal como se abrieron o se aplicaron por última vez.',
    start: 'Comparar',
    keys: 'N y P pasan a la diferencia siguiente y a la anterior, Esc cierra la comparación.',
    stop: 'Cerrar la comparación',
  },
  protect: {
    intro:
      'Crea una copia del documento que solo se abre con la contraseña (cifrado AES-256). La copia aparece en la lista con un candado; el original queda como está, editable.',
    noDocument: 'Abre un documento para protegerlo.',
    password: 'Contraseña',
    repeat: 'Repite la contraseña',
    mismatch: 'Las dos contraseñas no coinciden.',
    show: 'Mostrar la contraseña',
    note: 'Se incluyen los cambios aún no aplicados. Guarda bien la contraseña: si la pierdes, la copia protegida ya no se podrá abrir.',
    submit: 'Crear copia protegida',
    allowed: 'Quien abra el archivo con la contraseña puede',
    permissions: {
      print: 'Imprimir',
      printHighQuality: 'Imprimir en alta calidad',
      copy: 'Copiar texto e imágenes',
      modify: 'Modificar el contenido',
      annotate: 'Añadir comentarios y rellenar formularios',
      fillForms: 'Rellenar formularios',
      assemble: 'Añadir, girar y eliminar páginas',
    },
    denied: {
      print: 'la impresión',
      printHighQuality: 'la impresión en alta calidad',
      copy: 'la copia de texto e imágenes',
      modify: 'los cambios en el contenido',
      annotate: 'los comentarios',
      fillForms: 'el relleno de formularios',
      assemble: 'añadir, girar y eliminar páginas',
    },
    ownerPassword: 'Contraseña para quitar las restricciones',
    ownerHint: 'Distinta de la de apertura: quien la conoce abre el archivo sin restricciones.',
    ownerSame: 'Debe ser distinta de la contraseña de apertura; si no, las restricciones no sirven.',
    restrictionsNote: 'Las restricciones son una petición a los lectores de PDF: casi todos la respetan, pero no impiden de verdad imprimir o copiar.',
    current: 'Este archivo restringe {list}.',
    currentAdvice: 'Los cambios hechos aquí quitan las restricciones: las casillas de abajo parten de ellas, para volver a ponerlas en la copia protegida.',
    keptAdvice: 'Los cambios hechos aquí las mantienen, con la misma contraseña para quitarlas.',
    dropRestrictions: 'Quitar las restricciones',
  },

  properties: {
    intro:
      'La información que el PDF lleva consigo y que los lectores muestran en las propiedades del archivo. Se escribe con «Aplicar cambios» o al descargar, y se deshace como los demás cambios.',
    noDocument: 'Abre un documento para ver sus propiedades.',
    permissionsAdvice: 'Los cambios hechos aquí quitan las restricciones; para volver a ponerlas, crea una copia con «Proteger».',
    loading: 'Leyendo las propiedades…',
    fields: {
      title: 'Título',
      author: 'Autor',
      subject: 'Asunto',
      keywords: 'Palabras clave',
      creator: 'Creado con',
      producer: 'Producido por',
      creationDate: 'Creado el',
      modDate: 'Modificado el',
    },
    hints: {
      title: 'Los lectores de PDF lo muestran en lugar del nombre del archivo',
      creator: 'La aplicación en la que se creó el documento',
      producer: 'El programa que escribió el PDF',
    },
    keywordsPlaceholder: 'separadas por comas',
    modified: '· modificado',
    inFile: 'En el archivo: {date}',
    clearAll: 'Quitar todas las propiedades',
    clearAllHint: 'Quita todas las propiedades, por ejemplo antes de compartir el archivo',
  },

  images: {
    intro:
      'Las imágenes que el PDF ya contiene: fotos, logotipos, escaneos. Quitarlas es un cambio como los demás: se puede deshacer, y se aplica con «Aplicar cambios» o al descargar. Sustituir una por otra imagen se aplica enseguida, en todas las páginas donde aparece, y también se puede deshacer.',
    noDocument: 'Abre un documento para ver sus imágenes.',
    searching: 'Buscando imágenes…',
    none: 'No hay imágenes en este documento. Los logotipos y gráficos dibujados como formas vectoriales no son imágenes y no aparecen aquí.',
    /** `count` is `count` below, in bold; `size` the bytes, formatted. */
    summary: '{count}, {size} en total',
    count: '1 imagen | {n} imágenes',
    removing: '· {count} por quitar ({size})',
    list: 'Imágenes del documento',
    showOnPage: 'Mostrar en la página {page}',
    toRemove: 'Por quitar',
    /** `pages` is e.g. "página 3" or "páginas 1, 4". */
    downloadOf: 'Descargar la imagen ({pages})',
    download: 'Descargar la imagen',
    restoreOf: 'Restaurar la imagen ({pages})',
    restore: 'Restaurar',
    removeFrom: 'Quitar la imagen ({pages})',
    removeEverywhere: 'Quitar de todas las páginas',
    remove: 'Quitar',
    someOnly:
      'Para quitar una imagen solo de algunas páginas, ábrela: en la página eliges si quitarla ahí o en todas partes.',
    replace: 'Sustituir',
    replaceOf: 'Sustituir la imagen de {pages}',
    replaceEverywhere: 'Sustituir en todas las páginas',
    cannotReplace:
      'Esta imagen está escrita dentro de la página (o es una máscara): no se puede sustituir',
    /** A lighter copy: the Alleggerisci tool does it. */
    compress: {
      title: 'Aligerar el archivo',
      hint: 'Para una copia más ligera, también con las imágenes recomprimidas, está la herramienta Aligerar.',
      open: 'Abrir Aligerar',
    },
  },

  lighten: {
    intro:
      'Crea una copia más ligera del documento tal como está ahora, cambios pendientes incluidos. El original queda como estaba.',
    noDocument: 'Abre un documento para aligerarlo.',
    how: 'Cómo',
    levels: {
      lossless: {
        label: 'Sin pérdida',
        hint: 'Quita miniaturas y datos privados, guarda una sola vez las fuentes e imágenes iguales, lo comprime todo: la calidad no cambia.',
      },
      high: { label: 'Imágenes en alta calidad', hint: 'Además recomprime las imágenes: casi iguales al original (220 ppp)' },
      balanced: { label: 'Imágenes equilibradas', hint: 'Además recomprime las imágenes: buenas en pantalla y al imprimir (150 ppp)' },
      small: { label: 'Archivo pequeño', hint: 'Además recomprime las imágenes: para enviarlo o leerlo en pantalla (100 ppp)' },
    },
    removeXmp: 'Quitar también los metadatos XMP',
    removeXmpHint: 'Los necesitan los PDF/A: déjalos si el archivo debe seguir siendo PDF/A.',
    signedNote: 'Si el archivo tiene firma digital, en la copia las firmas ya no serán válidas.',
    submit: 'Crear la copia aligerada',
    result: {
      title: 'Resultado',
      sizes: 'De {before} a {after} (−{percent} %)',
      images: 'Imágenes: {size} menos',
      structure: 'Estructura: {size} menos',
      removed: '1 objeto inútil quitado | {n} objetos inútiles quitados',
      deduplicated: '1 objeto duplicado unido | {n} objetos duplicados unidos',
      recompressed: '1 flujo mejor comprimido | {n} flujos mejor comprimidos',
      notLighter: 'El archivo no se aligera: sigue ocupando {size} y no se ha creado ninguna copia.',
      fullFonts:
        '1 fuente está incrustada entera ({size}): esta herramienta no la reduce. | {n} fuentes están incrustadas enteras ({size}): esta herramienta no las reduce.',
      signed: 'El archivo tenía firma digital: en la copia las firmas ya no son válidas.',
      restrictionsKept:
        'La copia mantiene las restricciones del archivo: está cifrada como el original y, por eso, algo menos ligera.',
      backToOriginal: 'Volver al original',
    },
  },
  outline: {
    intro:
      'Los marcadores del documento. Haz clic en una entrada para ir a su página; con Mayús seleccionas todas las páginas hasta ella, con ⌘/Ctrl la añades a la selección. Puedes añadir, renombrar, mover y quitar entradas: los cambios se aplican con los demás. El índice se mantiene al eliminar, reordenar, extraer, mover o unir páginas.',
    noDocument: 'Abre un documento para ver su índice.',
    loading: 'Leyendo el índice…',
    none: 'Este documento no tiene índice.',
    tree: 'Índice del documento',
    untitled: 'Sin título',
    deleted: 'por eliminar',
    page: 'p. {page}',
    open: 'Abrir {title}',
    close: 'Cerrar {title}',
    nowhere: 'No lleva a ninguna página de este documento',
    add: 'Añadir una entrada para la página {page}',
    newTitle: 'Página {page}',
    commands: 'Comandos de la entrada elegida',
    commandsFor: 'Comandos para «{title}»',
    rename: 'Renombrar (F2 o doble clic)',
    renameLabel: 'Título de la entrada',
    moveUp: 'Subir (Alt+↑)',
    moveDown: 'Bajar (Alt+↓)',
    outdent: 'Reducir sangría (Alt+←)',
    indent: 'Sangrar bajo la entrada anterior (Alt+→)',
    remove: 'Eliminar, con las entradas de debajo (Supr)',
    keys: 'Elige una entrada con un clic y usa los comandos de arriba o el teclado.',
    link: 'enlace',
  },
} satisfies Messages['tools']
