import { Db } from '../../util-modeles/db';
import { Annonce } from '../../util-modeles/modeles';

/** Élèves concernés par la cible d'une annonce. */
export function elevesCibles(db: Db, cible: Annonce['cible']): string[] {
  return db.inscriptions
    .filter((i) => {
      if (!i.active) return false;
      const c = db.classes.find((x) => x.id === i.classeId);
      if (!c) return false;
      switch (cible.type) {
        case 'etablissement':
          return true;
        case 'cycle':
          return cible.ids.includes(c.cycle);
        case 'niveau':
          return cible.ids.includes(c.niveauId);
        case 'classe':
          return cible.ids.includes(c.id);
      }
    })
    .map((i) => i.eleveId);
}
