import { arrondir } from '../../../util-calculs/calculs';
import { EvaluationGrilleDto, GrilleNotesDto, LigneGrilleDto } from '../../../util-modeles/dto';
import { Classe } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { dtoPeriode, circuitDe, periodeDe } from '../service-bulletins';
import { elevesDeClasse, matieresDeClasse, resultatsClasse } from '../service-notes';

function classeAccessible(ctx: Contexte, id: string | null, niveau: 'consulter' | 'gerer'): Classe {
  const c = ctx.db.classes.find((x) => x.id === id);
  if (!c) throw introuvable('Classe introuvable');
  ctx.exigerSurCycle('pedagogie', niveau, c.cycle);
  return c;
}

/** Évaluations de la matière pour la période ; la composition est créée à la première saisie. */
function evaluationsMatiere(ctx: Contexte, classe: Classe, matiereId: string, periodeId: string, creer: boolean) {
  const db = ctx.db;
  let evals = db.evaluations.filter((e) => e.classeId === classe.id && e.matiereId === matiereId && e.periodeId === periodeId);
  if (creer && !evals.some((e) => e.type === 'composition')) {
    db.evaluations.push({ id: ctx.id('eva'), classeId: classe.id, matiereId, periodeId, type: 'composition', libelle: 'Composition', date: ctx.aujourdhui, bareme: 20, coefficient: 1 });
    evals = db.evaluations.filter((e) => e.classeId === classe.id && e.matiereId === matiereId && e.periodeId === periodeId);
  }
  const ordre = { devoir: 0, interrogation: 1, composition: 2 } as const;
  return evals.sort((a, b) => ordre[a.type] - ordre[b.type] || a.date.localeCompare(b.date));
}

function grille(ctx: Contexte, classe: Classe, matiereId: string, periodeId: string): GrilleNotesDto {
  const db = ctx.db;
  const periode = periodeDe(db, periodeId);
  const ligneMatiere = matieresDeClasse(db, classe).find((m) => m.matiereId === matiereId);
  if (!ligneMatiere) throw introuvable('Cette matière ne fait pas partie du programme de la classe.');
  const evals = evaluationsMatiere(ctx, classe, matiereId, periodeId, false);
  const res = resultatsClasse(db, classe.id, periodeId);
  const saisie = db.saisies.find((s) => s.classeId === classe.id && s.matiereId === matiereId && s.periodeId === periodeId);
  const notes = new Map(db.notes.filter((n) => evals.some((e) => e.id === n.evaluationId)).map((n) => [`${n.evaluationId}|${n.eleveId}`, n]));
  const lignes: LigneGrilleDto[] = elevesDeClasse(db, classe.id)
    .map((id) => db.eleves.find((e) => e.id === id)!)
    .sort((a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom))
    .map((e, i) => {
      const r = res.eleves.find((x) => x.eleveId === e.id)!.lignes.find((l) => l.matiereId === matiereId)!;
      const par: LigneGrilleDto['notes'] = {};
      for (const ev of evals) {
        const n = notes.get(`${ev.id}|${e.id}`);
        par[ev.id] = { valeur: n?.valeur ?? null, absent: !!n?.absent };
      }
      return { eleveId: e.id, numero: i + 1, nom: `${e.nom} ${e.prenom}`, notes: par, moyenneClasse: r.mc, composition: r.cp, moyenne: r.moyenne, etat: r.etat, appreciation: saisie?.appreciations[e.id] ?? '' };
    });
  const moyennes = lignes.map((l) => l.moyenne).filter((m): m is number => m !== null);
  const circuit = circuitDe(db, classe.id, periodeId);
  const statut = saisie?.statut ?? 'brouillon';
  const verrouille = statut === 'verrouillee' || (circuit?.etape ?? 1) > 3;
  const peutForcer = ctx.aPermission('pedagogie.modifier_verrouillee');
  return {
    periode: dtoPeriode(periode),
    classeId: classe.id,
    classeNom: classe.nom,
    cycle: classe.cycle,
    matiereId,
    matiereNom: db.matieres.find((m) => m.id === matiereId)?.nom ?? matiereId,
    coefficient: ligneMatiere.coefficient,
    formule: db.parametres.notation.formule === 'A' ? 'Moyenne = (moyenne de classe + 2 × composition) ÷ 3' : 'Moyenne = (moyenne de classe + composition) ÷ 2',
    statut,
    evaluations: evals.map<EvaluationGrilleDto>((e) => ({ id: e.id, libelle: e.libelle, type: e.type, bareme: e.bareme, coefficient: e.coefficient })),
    lignes,
    moyenneClasse: moyennes.length ? arrondir(moyennes.reduce((s, m) => s + m, 0) / moyennes.length, 2) : null,
    nbSup10: moyennes.filter((m) => m >= db.parametres.notation.seuilPassage).length,
    plusForte: moyennes.length ? Math.max(...moyennes) : null,
    plusFaible: moyennes.length ? Math.min(...moyennes) : null,
    compositionsSaisies: lignes.filter((l) => l.composition !== null).length,
    modifiable: ctx.peutSurCycle('pedagogie', 'gerer', classe.cycle) && (!verrouille || peutForcer),
    matieres: matieresDeClasse(db, classe).map((m) => ({ id: m.matiereId, nom: db.matieres.find((x) => x.id === m.matiereId)?.nom ?? m.matiereId })),
  };
}

export const ROUTES_NOTES: Route[] = [
  {
    methode: 'GET',
    motif: '/notes/grille',
    handler: (ctx) => {
      const c = classeAccessible(ctx, ctx.query.get('classeId'), 'consulter');
      const periode = periodeDe(ctx.db, ctx.query.get('periodeId'));
      const matiereId = ctx.query.get('matiereId') ?? matieresDeClasse(ctx.db, c)[0]?.matiereId;
      if (!matiereId) throw invalide('Aucune matière pour cette classe.');
      return grille(ctx, c, matiereId, periode.id);
    },
  },
  {
    methode: 'GET',
    motif: '/notes/classes',
    handler: (ctx) =>
      ctx.db.classes
        .filter((c) => ctx.cyclesVisibles.includes(c.cycle) && ctx.peutSurCycle('pedagogie', 'consulter', c.cycle) && c.cycle !== 'creche' && c.cycle !== 'maternelle')
        .map((c) => ({ id: c.id, nom: c.nom, cycle: c.cycle, matieres: matieresDeClasse(ctx.db, c).map((m) => ({ id: m.matiereId, nom: ctx.db.matieres.find((x) => x.id === m.matiereId)?.nom ?? '' })) })),
  },
  {
    methode: 'PUT',
    motif: '/notes/grille',
    handler: (ctx) => {
      const b = ctx.body as { classeId: string; matiereId: string; periodeId: string; notes: { evaluationId?: string; type?: 'composition'; eleveId: string; valeur: number | null; absent?: boolean }[]; appreciations?: Record<string, string>; valider?: boolean };
      const c = classeAccessible(ctx, b.classeId, 'gerer');
      const db = ctx.db;
      const periode = periodeDe(db, b.periodeId);
      const avant = grille(ctx, c, b.matiereId, periode.id);
      if (!avant.modifiable) throw refuse(avant.statut === 'verrouillee' ? 'Les notes sont verrouillées par la direction.' : 'La saisie est fermée pour cette matière.');
      if (periode.clotureNotes < ctx.aujourdhui && !ctx.aPermission('pedagogie.modifier_verrouillee')) throw conflit(`La saisie des notes est close depuis le ${periode.clotureNotes.split('-').reverse().join('/')}.`);
      const ids = new Set(elevesDeClasse(db, c.id));
      const evals = evaluationsMatiere(ctx, c, b.matiereId, periode.id, true);
      for (const n of b.notes ?? []) {
        if (!ids.has(n.eleveId)) throw invalide("Un élève ne fait pas partie de cette classe.");
        const ev = evals.find((e) => e.id === n.evaluationId) ?? (n.type === 'composition' ? evals.find((e) => e.type === 'composition') : undefined);
        if (!ev) throw invalide('Évaluation inconnue.');
        if (n.valeur !== null && (Number.isNaN(n.valeur) || n.valeur < 0 || n.valeur > ev.bareme)) throw invalide(`La note doit être comprise entre 0 et ${ev.bareme}.`);
        const existante = db.notes.find((x) => x.evaluationId === ev.id && x.eleveId === n.eleveId);
        if (existante) {
          existante.valeur = n.valeur;
          existante.absent = !!n.absent;
        } else db.notes.push({ id: ctx.id('not'), evaluationId: ev.id, eleveId: n.eleveId, valeur: n.valeur, absent: !!n.absent });
      }
      let saisie = db.saisies.find((s) => s.classeId === c.id && s.matiereId === b.matiereId && s.periodeId === periode.id);
      if (!saisie) {
        saisie = { id: ctx.id('sai'), classeId: c.id, matiereId: b.matiereId, periodeId: periode.id, statut: 'brouillon', appreciations: {} };
        db.saisies.push(saisie);
      }
      if (b.appreciations) saisie.appreciations = { ...saisie.appreciations, ...b.appreciations };
      if (b.valider) {
        saisie.statut = 'validee';
        saisie.valideeLe = ctx.maintenant;
        saisie.validePar = ctx.auteur.id;
        ctx.journaliser('notes.valider', `${c.nom} · ${db.matieres.find((m) => m.id === b.matiereId)?.nom}`);
      }
      return grille(ctx, c, b.matiereId, periode.id);
    },
  },
];
