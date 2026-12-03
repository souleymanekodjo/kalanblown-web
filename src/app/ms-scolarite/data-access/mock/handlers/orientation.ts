import { CandidatDto, OrientationDto, VoeuxDto } from '../../../util-modeles/dto';
import { CandidatExamen } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide } from '../erreurs';

function classeEleve(ctx: Contexte, eleveId: string) {
  const ins = ctx.db.inscriptions.find((i) => i.eleveId === eleveId && i.active);
  return ins ? ctx.db.classes.find((c) => c.id === ins.classeId) : undefined;
}

function dtoCandidat(ctx: Contexte, c: CandidatExamen): CandidatDto | null {
  const cl = classeEleve(ctx, c.eleveId);
  const e = ctx.db.eleves.find((x) => x.id === c.eleveId);
  if (!cl || !e) return null;
  return { id: c.id, eleveId: c.eleveId, nom: `${e.prenom} ${e.nom}`, classeNom: cl.nom, cycle: cl.cycle, examen: c.examen, dossierComplet: c.dossierComplet, identiteVerifiee: c.identiteVerifiee, resultat: c.resultat };
}

function orientation(ctx: Contexte): OrientationDto {
  const visibles = new Set(ctx.cyclesVisibles);
  const candidats = ctx.db.candidats.map((c) => dtoCandidat(ctx, c)).filter((c): c is CandidatDto => !!c && visibles.has(c.cycle)).sort((a, b) => a.examen.localeCompare(b.examen) || a.nom.localeCompare(b.nom));
  const voeux: VoeuxDto[] = ctx.db.voeux
    .map((v): VoeuxDto | null => {
      const cl = classeEleve(ctx, v.eleveId);
      const e = ctx.db.eleves.find((x) => x.id === v.eleveId);
      return cl && e && visibles.has(cl.cycle) ? { eleveId: v.eleveId, nom: `${e.prenom} ${e.nom}`, classeNom: cl.nom, cycle: cl.cycle, voeux: v.voeux, repondule: v.repondule, avisConseil: v.avisConseil } : null;
    })
    .filter((v): v is VoeuxDto => !!v)
    .sort((a, b) => a.classeNom.localeCompare(b.classeNom) || a.nom.localeCompare(b.nom));
  return { candidats, voeux, peutGerer: ctx.cyclesVisibles.some((c) => ctx.peutSurCycle('pedagogie', 'gerer', c)) };
}

export const ROUTES_ORIENTATION: Route[] = [
  {
    methode: 'GET',
    motif: '/orientation',
    handler: (ctx) => {
      ctx.exiger('pedagogie', 'consulter');
      return orientation(ctx);
    },
  },
  {
    methode: 'PUT',
    motif: '/orientation/candidats/:id',
    handler: (ctx) => {
      const c = ctx.db.candidats.find((x) => x.id === ctx.params['id']);
      if (!c) throw introuvable('Candidat introuvable');
      const cl = classeEleve(ctx, c.eleveId);
      if (cl) ctx.exigerSurCycle('pedagogie', 'gerer', cl.cycle);
      const b = ctx.body as Partial<Pick<CandidatExamen, 'dossierComplet' | 'identiteVerifiee' | 'resultat'>>;
      const n = { ...c, ...b };
      if (b.resultat !== undefined && b.resultat !== null && !['admis', 'ajourne'].includes(b.resultat)) throw invalide('Résultat inconnu.');
      if (n.resultat && !(n.dossierComplet && n.identiteVerifiee)) throw conflit("Le dossier doit être complet et l'identité vérifiée avant d'enregistrer un résultat.");
      c.dossierComplet = n.dossierComplet;
      c.identiteVerifiee = n.identiteVerifiee;
      if ('resultat' in b) c.resultat = b.resultat ?? undefined;
      ctx.journaliser('Dossier de candidat modifié', `${c.examen} · ${c.eleveId}`);
      return dtoCandidat(ctx, c);
    },
  },
  {
    methode: 'PUT',
    motif: '/orientation/voeux/:eleveId',
    handler: (ctx) => {
      const v = ctx.db.voeux.find((x) => x.eleveId === ctx.params['eleveId']);
      if (!v) throw introuvable("Fiche de vœux introuvable");
      const cl = classeEleve(ctx, v.eleveId);
      if (cl) ctx.exigerSurCycle('pedagogie', 'gerer', cl.cycle);
      const { avisConseil } = ctx.body as { avisConseil?: string };
      if (!v.voeux.length) throw conflit("L'élève n'a pas encore exprimé de vœux.");
      v.avisConseil = (avisConseil ?? '').trim();
      ctx.journaliser("Avis du conseil d'orientation", v.eleveId);
      return orientation(ctx).voeux.find((x) => x.eleveId === v.eleveId);
    },
  },
];
