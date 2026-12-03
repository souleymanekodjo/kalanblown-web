import { classer, moyenneDeClasse, moyenneGenerale, moyenneMatiere, arrondir, Rang } from '../../util-calculs/calculs';
import { Db } from '../../util-modeles/db';
import { Classe } from '../../util-modeles/modeles';

export interface LigneResultat {
  matiereId: string;
  coefficient: number;
  mc: number | null;
  cp: number | null;
  moyenne: number | null;
  etat: 'ok' | 'bloque' | 'vide';
  raison?: 'composition_absente' | 'composition_non_saisie';
}

export interface ResultatEleve {
  eleveId: string;
  lignes: LigneResultat[];
  totalCoefficients: number;
  totalPoints: number;
  moyenne: number | null;
  rang?: Rang;
}

export interface ResultatClasse {
  classeId: string;
  periodeId: string;
  eleves: ResultatEleve[];
  moyenneClasse: number | null;
  effectifClasse: number;
}

export function elevesDeClasse(db: Db, classeId: string): string[] {
  return db.inscriptions.filter((i) => i.active && i.classeId === classeId).map((i) => i.eleveId);
}

/** Matières (avec coefficients) évaluées pour une classe : filtre sur la série au lycée. */
export function matieresDeClasse(db: Db, classe: Classe) {
  return db.matieresNiveau.filter((m) => m.niveauId === classe.niveauId && (!m.serie || m.serie === classe.serie));
}

/** Calcule moyennes par matière, moyenne générale et rang de tous les élèves d'une classe pour une période (SFD § 8). */
export function resultatsClasse(db: Db, classeId: string, periodeId: string): ResultatClasse {
  const classe = db.classes.find((c) => c.id === classeId)!;
  const formule = db.parametres.notation.formule;
  const decimales = db.parametres.notation.decimales ?? 2;
  const circuit = db.circuits.find((c) => c.classeId === classeId && c.periodeId === periodeId);
  const evals = db.evaluations.filter((e) => e.classeId === classeId && e.periodeId === periodeId);
  const notes = new Map<string, { valeur: number | null; absent: boolean }>();
  const idsEval = new Set(evals.map((e) => e.id));
  for (const n of db.notes) if (idsEval.has(n.evaluationId)) notes.set(`${n.evaluationId}|${n.eleveId}`, { valeur: n.valeur, absent: !!n.absent });
  const mats = matieresDeClasse(db, classe);

  const eleves: ResultatEleve[] = elevesDeClasse(db, classeId).map((eleveId) => {
    const lignes: LigneResultat[] = mats.map((m) => {
      const ev = evals.filter((e) => e.matiereId === m.matiereId);
      const devoirs = ev
        .filter((e) => e.type !== 'composition')
        .map((e) => ({ valeur: notes.get(`${e.id}|${eleveId}`)?.valeur ?? null, absent: notes.get(`${e.id}|${eleveId}`)?.absent, bareme: e.bareme, coefficient: e.coefficient }));
      const compo = ev.find((e) => e.type === 'composition');
      const nCp = compo ? notes.get(`${compo.id}|${eleveId}`) : undefined;
      const cp = nCp?.valeur !== null && nCp?.valeur !== undefined ? (nCp.valeur * 20) / (compo!.bareme || 20) : null;
      const mc = moyenneDeClasse(devoirs);
      const exception = !!circuit?.exceptionsComposition.some((x) => x.eleveId === eleveId && x.matiereId === m.matiereId);
      const r = moyenneMatiere({ mc, cp, cpAbsent: !!nCp?.absent, exception, sansComposition: !m.compteComposition }, formule);
      return {
        matiereId: m.matiereId,
        coefficient: m.coefficient,
        mc: mc === null ? null : arrondir(mc, decimales),
        cp: cp === null ? null : arrondir(cp, decimales),
        moyenne: r.etat === 'ok' ? arrondir(r.moyenne, decimales) : null,
        etat: r.etat,
        raison: r.etat === 'bloque' ? r.raison : undefined,
      };
    });
    const g = moyenneGenerale(lignes.map((l) => ({ matiereId: l.matiereId, coefficient: l.coefficient, moyenne: l.moyenne })), decimales);
    return { eleveId, lignes, totalCoefficients: g.totalCoefficients, totalPoints: g.totalPoints, moyenne: g.moyenne };
  });

  const { rangs } = classer(eleves.map((e) => ({ id: e.eleveId, moyenne: e.moyenne })), decimales);
  for (const e of eleves) e.rang = rangs.get(e.eleveId);
  const avecMoyenne = eleves.filter((e) => e.moyenne !== null);
  return {
    classeId,
    periodeId,
    eleves,
    moyenneClasse: avecMoyenne.length ? arrondir(avecMoyenne.reduce((s, e) => s + e.moyenne!, 0) / avecMoyenne.length, decimales) : null,
    effectifClasse: avecMoyenne.length,
  };
}
