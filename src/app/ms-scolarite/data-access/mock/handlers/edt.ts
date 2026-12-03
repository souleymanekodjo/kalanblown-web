import { CaseEdtDto, EdtDto, RemplacementDto } from '../../../util-modeles/dto';
import { Creneau } from '../../../util-modeles/modeles';
import { Db } from '../../../util-modeles/db';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide } from '../erreurs';
import { nomMembre } from '../service-bulletins';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

const chevauche = (a: Creneau, b: Creneau) => a.jour === b.jour && a.debut < b.fin && b.debut < a.fin;
const effectif = (c: Creneau) => c.remplacantId ?? c.enseignantId;

function lundiDe(iso: string): Date {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Conflits d'un créneau avec les autres de l'établissement : enseignant, salle (hors terrain partagé) ou classe. */
function conflitsDe(db: Db, c: Creneau): string[] {
  const res: string[] = [];
  const salle = db.salles.find((s) => s.id === c.salleId);
  for (const o of db.creneaux) {
    if (o.id === c.id || !chevauche(c, o)) continue;
    const autre = db.classes.find((x) => x.id === o.classeId)?.nom ?? o.classeId;
    if (o.classeId === c.classeId) res.push(`La classe a déjà ${db.matieres.find((m) => m.id === o.matiereId)?.nom ?? 'un cours'} à ce moment`);
    if (effectif(c) && effectif(c) === effectif(o)) res.push(`${nomMembre(db, effectif(c))} enseigne déjà en ${autre}`);
    if (c.salleId && c.salleId === o.salleId && salle?.type !== 'sport') res.push(`${salle?.nom ?? 'Salle'} occupée par la ${autre}`);
  }
  return res;
}

function caseDe(db: Db, c: Creneau, avecConflit: boolean): CaseEdtDto {
  const conflits = avecConflit ? conflitsDe(db, c) : [];
  return {
    id: c.id,
    jour: c.jour,
    debut: c.debut,
    fin: c.fin,
    matiere: db.matieres.find((m) => m.id === c.matiereId)?.nom ?? c.matiereId,
    classeId: c.classeId,
    classe: db.classes.find((x) => x.id === c.classeId)?.nom ?? c.classeId,
    enseignantId: c.enseignantId,
    enseignant: nomMembre(db, c.enseignantId),
    salleId: c.salleId,
    salle: db.salles.find((s) => s.id === c.salleId)?.nom ?? '—',
    remplacant: c.remplacantId ? nomMembre(db, c.remplacantId) : undefined,
    conflit: conflits[0],
  };
}

function edt(ctx: Contexte, vue: EdtDto['vue'], id: string | null, semaine: string | null): EdtDto {
  const db = ctx.db;
  const visibles = new Set(ctx.cyclesVisibles);
  const classes = db.classes.filter((c) => visibles.has(c.cycle) && db.creneaux.some((k) => k.classeId === c.id)).sort((a, b) => a.nom.localeCompare(b.nom));
  const idsClasses = new Set(classes.map((c) => c.id));
  const enseignants = db.membres.filter((m) => db.creneaux.some((k) => idsClasses.has(k.classeId) && (k.enseignantId === m.id || k.remplacantId === m.id))).sort((a, b) => a.nom.localeCompare(b.nom));
  const salles = db.salles.filter((s) => db.creneaux.some((k) => idsClasses.has(k.classeId) && k.salleId === s.id));
  const cibleId = id ?? (vue === 'classe' ? classes[0]?.id : vue === 'enseignant' ? enseignants[0]?.id : salles[0]?.id) ?? '';
  const filtre = (k: Creneau) => idsClasses.has(k.classeId) && (vue === 'classe' ? k.classeId === cibleId : vue === 'enseignant' ? effectif(k) === cibleId : k.salleId === cibleId);
  const creneaux = db.creneaux.filter(filtre).sort((a, b) => a.jour - b.jour || a.debut.localeCompare(b.debut));
  const cases = creneaux.map((k) => caseDe(db, k, true));
  const lundi = lundiDe(semaine ?? ctx.aujourdhui);
  const vendredi = new Date(lundi);
  vendredi.setDate(lundi.getDate() + 4);
  const plages = [...new Map(db.creneaux.filter((k) => idsClasses.has(k.classeId)).map((k) => [`${k.debut}-${k.fin}`, { debut: k.debut, fin: k.fin }])).values()].sort((a, b) => a.debut.localeCompare(b.debut));
  const cibleNom = vue === 'classe' ? (classes.find((c) => c.id === cibleId)?.nom ?? '') : vue === 'enseignant' ? nomMembre(db, cibleId) : (salles.find((s) => s.id === cibleId)?.nom ?? '');
  return {
    vue,
    cibleId,
    cibleNom,
    semaine: { debut: iso(lundi), fin: iso(vendredi), jours: JOURS },
    plages,
    cases,
    conflits: [...new Set(cases.filter((c) => c.conflit).map((c) => `${c.matiere} (${JOURS[c.jour - 1]} ${c.debut}) : ${c.conflit}`))],
    options: {
      classes: classes.map((c) => ({ id: c.id, nom: c.nom })),
      enseignants: enseignants.map((m) => ({ id: m.id, nom: `${m.prenom} ${m.nom}` })),
      salles: salles.map((s) => ({ id: s.id, nom: s.nom })),
      matieres: db.matieres.map((m) => ({ id: m.id, nom: m.nom })),
    },
    modifiable: ctx.peutSurCycle('parametres', 'gerer', 'primaire') || ctx.aPermission('pedagogie.modifier_verrouillee'),
  };
}

function remplacements(ctx: Contexte): RemplacementDto[] {
  const db = ctx.db;
  const jour = ((new Date(`${ctx.aujourdhui}T12:00:00`).getDay() + 6) % 7) + 1;
  const absents = new Set(db.membres.filter((m) => m.absentAujourdhui).map((m) => m.id));
  return db.creneaux
    .filter((k) => k.jour === jour && k.enseignantId && absents.has(k.enseignantId))
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .map((k) => {
      const libres = db.membres.filter((m) => m.statut === 'actif' && m.fonctionId === 'fn-enseignant' && !absents.has(m.id) && !db.creneaux.some((o) => effectif(o) === m.id && chevauche(k, o)));
      return {
        creneauId: k.id,
        enseignantAbsent: nomMembre(db, k.enseignantId),
        classe: db.classes.find((c) => c.id === k.classeId)?.nom ?? k.classeId,
        matiere: db.matieres.find((m) => m.id === k.matiereId)?.nom ?? k.matiereId,
        debut: k.debut,
        fin: k.fin,
        salle: db.salles.find((s) => s.id === k.salleId)?.nom ?? '—',
        remplacantId: k.remplacantId,
        remplacant: k.remplacantId ? nomMembre(db, k.remplacantId) : undefined,
        disponibles: libres.map((m) => ({ id: m.id, nom: `${m.prenom} ${m.nom}` })),
      };
    });
}

function ecrire(ctx: Contexte): void {
  ctx.exiger('parametres', 'gerer', 'global');
}

export const ROUTES_EDT: Route[] = [
  {
    methode: 'GET',
    motif: '/edt',
    handler: (ctx) => {
      ctx.exiger('pedagogie', 'consulter');
      const vue = (ctx.query.get('vue') ?? 'classe') as EdtDto['vue'];
      if (!['classe', 'enseignant', 'salle'].includes(vue)) throw invalide('Vue inconnue.');
      return edt(ctx, vue, ctx.query.get('id'), ctx.query.get('semaine'));
    },
  },
  {
    methode: 'GET',
    motif: '/edt/remplacements',
    handler: (ctx) => {
      ctx.exiger('pedagogie', 'consulter');
      return remplacements(ctx);
    },
  },
  {
    methode: 'POST',
    motif: '/edt/creneaux',
    handler: (ctx) => {
      ecrire(ctx);
      const b = ctx.body as Partial<Creneau>;
      if (!ctx.db.classes.some((c) => c.id === b.classeId)) throw introuvable('Classe introuvable');
      if (!b.matiereId || !ctx.db.matieres.some((m) => m.id === b.matiereId)) throw invalide('Choisir une matière.');
      if (!b.jour || b.jour < 1 || b.jour > 6) throw invalide('Jour invalide.');
      if (!b.debut || !b.fin || !HEURE.test(b.debut) || !HEURE.test(b.fin) || b.debut >= b.fin) throw invalide('Horaires invalides : le début doit précéder la fin.');
      const c: Creneau = { id: ctx.id('cr'), classeId: b.classeId!, jour: b.jour, debut: b.debut, fin: b.fin, matiereId: b.matiereId, enseignantId: b.enseignantId, salleId: b.salleId };
      ctx.db.creneaux.push(c);
      ctx.journaliser('Cours ajouté', ctx.db.classes.find((x) => x.id === c.classeId)!.nom);
      return caseDe(ctx.db, c, true);
    },
  },
  {
    methode: 'PUT',
    motif: '/edt/creneaux/:id',
    handler: (ctx) => {
      ecrire(ctx);
      const c = ctx.db.creneaux.find((x) => x.id === ctx.params['id']);
      if (!c) throw introuvable('Cours introuvable');
      const b = ctx.body as Partial<Creneau>;
      const n = { ...c, ...b };
      if (n.jour < 1 || n.jour > 6) throw invalide('Jour invalide.');
      if (!HEURE.test(n.debut) || !HEURE.test(n.fin) || n.debut >= n.fin) throw invalide('Horaires invalides : le début doit précéder la fin.');
      const ancien = `${JOURS[c.jour - 1]} ${c.debut}`;
      Object.assign(c, { jour: n.jour, debut: n.debut, fin: n.fin, salleId: n.salleId, enseignantId: n.enseignantId, matiereId: n.matiereId });
      ctx.journaliser('Cours déplacé', ctx.db.classes.find((x) => x.id === c.classeId)?.nom ?? c.classeId, ancien, `${JOURS[c.jour - 1]} ${c.debut}`);
      return caseDe(ctx.db, c, true);
    },
  },
  {
    methode: 'DELETE',
    motif: '/edt/creneaux/:id',
    handler: (ctx) => {
      ecrire(ctx);
      const i = ctx.db.creneaux.findIndex((x) => x.id === ctx.params['id']);
      if (i < 0) throw introuvable('Cours introuvable');
      if (ctx.db.appels.some((a) => a.creneau === ctx.params['id'])) throw conflit('Un appel a déjà été fait sur ce cours : il ne peut plus être supprimé.');
      ctx.db.creneaux.splice(i, 1);
      return { ok: true };
    },
  },
  {
    methode: 'PUT',
    motif: '/edt/creneaux/:id/remplacant',
    handler: (ctx) => {
      ecrire(ctx);
      const c = ctx.db.creneaux.find((x) => x.id === ctx.params['id']);
      if (!c) throw introuvable('Cours introuvable');
      const { remplacantId } = ctx.body as { remplacantId: string | null };
      if (remplacantId) {
        const m = ctx.db.membres.find((x) => x.id === remplacantId);
        if (!m || m.absentAujourdhui) throw invalide('Ce remplaçant n\'est pas disponible.');
        if (ctx.db.creneaux.some((o) => o.id !== c.id && effectif(o) === remplacantId && chevauche(c, o))) throw conflit(`${m.prenom} ${m.nom} enseigne déjà à ce moment.`);
        c.remplacantId = remplacantId;
        ctx.notifierWeb(remplacantId, 'Remplacement', `Vous remplacez en ${ctx.db.classes.find((x) => x.id === c.classeId)?.nom} à ${c.debut}.`);
      } else delete c.remplacantId;
      ctx.journaliser(remplacantId ? 'Remplaçant désigné' : 'Remplaçant retiré', c.id);
      return remplacements(ctx);
    },
  },
];
