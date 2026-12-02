/** French messages: store. */
import type { Messages } from '../it'

export default {
  /** What went wrong, as the error bar shows it. */
  errors: {
    notPdfOrJpeg: '{name} : ce n’est ni un PDF ni une image JPEG',
    insertProtected:
      '{name} est protégé par mot de passe : ouvrez-le et déverrouillez-le, puis insérez la copie déverrouillée',
    noDocument: 'aucun document',
    noActiveDocument: 'aucun document actif',
    emptyDocument: 'le document serait vide : annulez au moins une suppression avant de confirmer',
    wrongPassword: 'mot de passe incorrect',
    jpegColorSpace:
      'espace colorimétrique JPEG non pris en charge : {space} (pris en charge : RVB, niveaux de gris)',
    invalidJpeg: 'JPEG non valide : {detail}',
    imageDecode: 'impossible de décoder l’image',
    imageDraw: 'impossible de dessiner l’image',
    cannotWrite: 'Impossible d’écrire dans « {name} » : le fichier n’a pas été enregistré',
  },
  /** What just happened, as the notice at the bottom says it. */
  notices: {
    merged: '{n} documents fusionnés : les originaux restent ouverts',
    inserted: '1 page insérée | {n} pages insérées',
    watermarked: 'Filigrane ajouté à 1 page | Filigrane ajouté à {n} pages',
    pageLabels: 'Numéros ajoutés à 1 page | Numéros ajoutés à {n} pages',
    blankPage: 'Page blanche insérée en position {position}',
    duplicated: 'Page dupliquée | {n} pages dupliquées',
    moved: '1 page déplacée dans « {target} » | {n} pages déplacées dans « {target} »',
    copied: '1 page copiée dans « {target} » | {n} pages copiées dans « {target} »',
    created: '« {name} » créé : l’original reste inchangé',
    split: '1 document créé | {n} documents créés : l’original reste inchangé',
    extracted: '1 page dans « {name} » | {n} pages dans « {name} »',
    protected: '« {name} » créé, protégé par mot de passe : l’original reste inchangé',
    unlocked: '« {name} » créé, sans mot de passe',
    imageReplaced: 'Image remplacée | Image remplacée sur {n} pages',
    /** `before`/`after`: the file's size, formatted. */
    cropped: '1 page rognée | {n} pages rognées',
    nothingToCrop: 'Aucune marge blanche à retirer',
    uncropped: '1 page de nouveau entière | {n} pages de nouveau entières',
    saved: 'Enregistré dans « {name} »',
    flattened: 'Formulaire aplati : 1 champ dessiné dans la page | Formulaire aplati : {n} champs dessinés dans les pages',
    lightened: '« {name} » créé : de {before} à {after} (−{percent} %)',
    nothingToLighten: 'Le fichier ne s’allège pas : il reste tel quel',
    redactionMarked: '1 zone marquée à caviarder | {n} zones marquées à caviarder',
  },
  /** The buttons on the notices. */
  actions: {
    open: 'Ouvrir',
    backToOriginal: 'Revenir à l’original',
    backToProtected: 'Revenir au document protégé',
    saveAs: 'Enregistrer sous…',
  },
  /** Names given to the documents and files the app makes. */
  names: {
    merged: 'Fusion de {n} documents.pdf',
    nup: '{base} ({n} par feuille).pdf',
    booklet: '{base} (livret).pdf',
    part: '{base} (partie {index} sur {total}).pdf',
    extracted: '{base} (extrait).pdf',
    protected: '{base} (protégé).pdf',
    unlocked: '{base} (déverrouillé).pdf',
    lightened: '{base} (allégé).pdf',
    image: '{base} - image {n}.{extension}',
    signature: 'Signature {n}',
  },
  /** Adding signatures and images to the library. */
  library: {
    whiteBackground: 'Le fond blanc de l’image a été rendu transparent.',
    unreadable: 'Image illisible : {reason}',
  },
} satisfies Messages['store']
