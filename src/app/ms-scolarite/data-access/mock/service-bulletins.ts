import { Db } from '../../util-modeles/db';
import { CircuitBulletin, Classe, Periode } from '../../util-modeles/modeles';
import { PeriodeDto } from '../../util-modeles/dto';
import { introuvable } from './erreurs';
import { matieresDeClasse } from './service-notes';

export const dtoPeriode = (p: Periode): PeriodeDto => ({ id: p.id, libelle: p.libelle, clotureNotes: p.clotureNotes, conseil: p.conseil, remiseBulletins: p.remiseBulletins });

/** Période demandée, ou celle qui contient la date du jour. */
export function periodeDe(db: Db, id: string | null | undefined): Periode {
  const auj = db.maintenant.slice(0, 10);
  const p = id ? db.periodes.find((x) => x.id === id) : (db.periodes.find((x) => x.debut <= auj && auj <= x.fin) ?? db.periodes[0]);
  if (!p) throw introuvable('Période introuvable');
  return p;
}

export function circuitDe(db: Db, classeId: string, periodeId: string): CircuitBulletin | undefined {
  return db.circuits.find((c) => c.classeId === classeId && c.periodeId === periodeId);
}

/** Matières d'une classe avec leur état de saisie (brouillon par défaut). */
export function etatSaisies(db: Db, classe: Classe, periodeId: string) {
  return matieresDeClasse(db, classe).map((m) => {
    const s = db.saisies.find((x) => x.classeId === classe.id && x.matiereId === m.matiereId && x.periodeId === periodeId);
    return { ligne: m, saisie: s, statut: s?.statut ?? ('brouillon' as const) };
  });
}

export function nomMembre(db: Db, id?: string): string {
  const m = db.membres.find((x) => x.id === id);
  return m ? `${m.prenom} ${m.nom}` : '—';
}

/** Enseignant d'une matière dans une classe : affectation, sinon titulaire. */
export function enseignantMatiere(db: Db, classe: Classe, matiereId: string): string {
  const a = db.affectations.find((x) => x.classeId === classe.id && x.matiereId === matiereId);
  return nomMembre(db, a?.membreId ?? classe.titulaireId);
}
