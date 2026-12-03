import { DeveloppementClasseDto, DeveloppementEleveDto, EnfantJournalDto, JournalDto } from '../../../util-modeles/dto';
import { Classe, EvenementCreche, NiveauDeveloppement, TypeEvenementCreche } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { dtoPeriode, nomMembre, periodeDe } from '../service-bulletins';
import { elevesDeClasse } from '../service-notes';

const TYPES_SAISIE: TypeEvenementCreche[] = ['arrivee', 'depart', 'repas', 'biberon', 'sieste_debut', 'sieste_fin', 'change', 'humeur', 'activite', 'soin', 'observation'];
const REPAS = ['tout', '¾', '½', '¼', 'rien'];
const HUMEURS = ['Joyeux', 'Calme', 'Fatigué', 'Grincheux'];
const NIVEAUX: NiveauDeveloppement[] = ['acquis', 'en_cours', 'a_renforcer'];

const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/** Classes du cycle préscolaire accessibles à l'utilisateur ; une éducatrice ne voit que son groupe (SFD § 4.2). */
function classesAccessibles(ctx: Contexte, cycle: 'creche' | 'maternelle'): Classe[] {
  const m = ctx.membre!;
  return ctx.db.classes.filter((c) => {
    if (c.cycle !== cycle || !ctx.peutSurCycle('pedagogie', 'consulter', cycle)) return false;
    if (m.fonctionId !== 'fn-educatrice') return true;
    return c.titulaireId === m.id || ctx.db.affectations.some((a) => a.classeId === c.id && a.membreId === m.id);
  });
}

function classe(ctx: Contexte, id: string | null, cycle: 'creche' | 'maternelle', niveau: 'consulter' | 'gerer'): Classe {
  const c = ctx.db.classes.find((x) => x.id === id);
  if (!c || c.cycle !== cycle) throw introuvable('Groupe introuvable');
  ctx.exigerSurCycle('pedagogie', niveau, c.cycle);
  if (!classesAccessibles(ctx, cycle).some((x) => x.id === c.id)) throw refuse("Accès limité à votre groupe.");
  return c;
}

function absentsDuJour(ctx: Contexte, classeId: string, date: string): Map<string, string> {
  const appels = new Set(ctx.db.appels.filter((a) => a.classeId === classeId && a.date === date).map((a) => a.id));
  const res = new Map<string, string>();
  for (const p of ctx.db.presences) if (appels.has(p.appelId) && p.statut === 'absent') res.set(p.eleveId, p.justification?.motif ?? 'Absence non signalée');
  return res;
}

function journal(ctx: Contexte, c: Classe): JournalDto {
  const db = ctx.db;
  const date = ctx.aujourdhui;
  const absents = absentsDuJour(ctx, c.id, date);
  const ids = elevesDeClasse(db, c.id);
  const evts = db.evenementsCreche.filter((e) => e.date === date && ids.includes(e.eleveId));
  const enfants: EnfantJournalDto[] = ids
    .map((id) => db.eleves.find((e) => e.id === id)!)
    .sort((a, b) => a.prenom.localeCompare(b.prenom))
    .map((e) => {
      const mine = evts.filter((x) => x.eleveId === e.id).sort((a, b) => a.heure.localeCompare(b.heure));
      const arrivee = mine.find((x) => x.type === 'arrivee');
      const depart = mine.find((x) => x.type === 'depart');
      const dernier = (t: TypeEvenementCreche) => [...mine].reverse().find((x) => x.type === t);
      const debut = dernier('sieste_debut');
      const fin = dernier('sieste_fin');
      return {
        eleveId: e.id,
        nom: e.nom,
        prenom: e.prenom,
        statut: absents.has(e.id) ? 'absent' : depart ? 'parti' : arrivee ? 'present' : 'attendu',
        arrivee: arrivee?.heure,
        depart: depart?.heure,
        humeur: dernier('humeur')?.valeur,
        repas: dernier('repas')?.valeur,
        siesteDepuis: debut && (!fin || fin.heure < debut.heure) ? debut.heure : undefined,
        changes: mine.filter((x) => x.type === 'change').length,
        evenements: mine.filter((x) => x.type !== 'activite').map((x) => ({ id: x.id, heure: x.heure, type: x.type, valeur: x.valeur, detail: x.detail, personne: x.personne })),
        motifAbsence: absents.get(e.id),
        personnesAutorisees: e.personnesAutorisees.map((p) => ({ nom: p.nom, lien: p.lien })),
      } as EnfantJournalDto;
    });
  const activites = new Map<string, { heure: string; libelle: string; fait: boolean }>();
  for (const e of evts.filter((x) => x.type === 'activite')) activites.set(`${e.heure}|${e.valeur}`, { heure: e.heure, libelle: e.valeur, fait: e.heure <= ctx.maintenant.slice(11, 16) });
  const alertes: JournalDto['alertes'] = [];
  for (const e of enfants) {
    if (e.statut === 'absent') alertes.push({ eleve: `${e.prenom} ${e.nom}`, titre: 'Absent(e)', detail: e.motifAbsence ?? 'Absence non signalée' });
    if (e.siesteDepuis && minutes(ctx.maintenant.slice(11, 16)) - minutes(e.siesteDepuis) > 150) alertes.push({ eleve: `${e.prenom} ${e.nom}`, titre: 'Sieste à surveiller', detail: `Endormi(e) depuis ${e.siesteDepuis}` });
    for (const x of e.evenements.filter((v) => v.type === 'soin')) alertes.push({ eleve: `${e.prenom} ${e.nom}`, titre: 'Soin donné', detail: `${x.valeur} à ${x.heure}` });
  }
  const presents = enfants.filter((e) => e.statut === 'present').length;
  const departs = enfants.filter((e) => e.statut === 'present' || e.statut === 'attendu').map((e) => ({ eleve: `${e.prenom} ${e.nom}`, personne: e.personnesAutorisees[0] ? `${e.personnesAutorisees[0].nom} (${e.personnesAutorisees[0].lien.toLowerCase()})` : 'Personne autorisée à confirmer' }));
  return {
    date,
    classes: classesAccessibles(ctx, 'creche').map((x) => ({ id: x.id, nom: x.nom })),
    classe: { id: c.id, nom: c.nom, niveau: db.niveaux.find((n) => n.id === c.niveauId)?.libelle ?? '', effectif: ids.length, educatrice: nomMembre(db, c.titulaireId) },
    attendus: ids.length,
    presents: presents + enfants.filter((e) => e.statut === 'parti').length,
    absents: enfants.filter((e) => e.statut === 'absent').length,
    aRecuperer: presents,
    enfants,
    activites: [...activites.values()].sort((a, b) => a.heure.localeCompare(b.heure)),
    alertes,
    departs,
    peutSaisir: ctx.peutSurCycle('pedagogie', 'gerer', 'creche'),
  };
}

function developpement(ctx: Contexte, c: Classe, periodeId: string | null): DeveloppementClasseDto {
  const db = ctx.db;
  const periode = periodeDe(db, periodeId);
  const domaines = db.parametres.domainesDeveloppement;
  const ids = elevesDeClasse(db, c.id);
  const evals = db.developpement.filter((d) => d.periodeId === periode.id && ids.includes(d.eleveId));
  const lignes = ids
    .map((id) => db.eleves.find((e) => e.id === id)!)
    .sort((a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom))
    .map((e) => ({
      eleveId: e.id,
      nom: `${e.prenom} ${e.nom}`,
      niveaux: Object.fromEntries(domaines.map((d) => { const x = evals.find((v) => v.eleveId === e.id && v.domaine === d); return [d, x ? { niveau: x.niveau, observation: x.observation } : undefined]; })),
    }));
  const renseignes = lignes.filter((l) => domaines.every((d) => l.niveaux[d])).length;
  return {
    classe: { id: c.id, nom: c.nom, cycle: c.cycle, effectif: ids.length },
    classes: classesAccessibles(ctx, c.cycle as 'creche' | 'maternelle').map((x) => ({ id: x.id, nom: x.nom })),
    periode: dtoPeriode(periode),
    periodes: db.periodes.map(dtoPeriode),
    domaines,
    lignes,
    renseignes,
    attendus: ids.length,
    peutSaisir: ctx.peutSurCycle('pedagogie', 'gerer', c.cycle),
  };
}

export const ROUTES_PRESCOLAIRE: Route[] = [
  {
    methode: 'GET',
    motif: '/journal',
    handler: (ctx) => {
      const liste = classesAccessibles(ctx, 'creche');
      if (!liste.length) throw refuse('Aucun groupe de crèche accessible.');
      const c = ctx.query.get('classeId') ? classe(ctx, ctx.query.get('classeId'), 'creche', 'consulter') : liste[0];
      return journal(ctx, c);
    },
  },
  {
    methode: 'POST',
    motif: '/journal/evenements',
    handler: (ctx) => {
      const b = ctx.body as { eleveId: string; type: TypeEvenementCreche; valeur?: string; detail?: string; personne?: string };
      const ins = ctx.db.inscriptions.find((i) => i.eleveId === b.eleveId && i.active);
      const c = ins ? ctx.db.classes.find((x) => x.id === ins.classeId) : undefined;
      if (!c || c.cycle !== 'creche') throw introuvable('Enfant introuvable');
      classe(ctx, c.id, 'creche', 'gerer');
      if (!TYPES_SAISIE.includes(b.type)) throw invalide("Type d'événement inconnu.");
      const date = ctx.aujourdhui;
      const aujourdhui = ctx.db.evenementsCreche.filter((e) => e.eleveId === b.eleveId && e.date === date);
      if (absentsDuJour(ctx, c.id, date).has(b.eleveId) && b.type !== 'observation') throw conflit('Cet enfant est absent aujourd\'hui.');
      if (b.type === 'arrivee' && aujourdhui.some((e) => e.type === 'arrivee')) throw conflit("L'arrivée est déjà enregistrée.");
      if (b.type !== 'arrivee' && b.type !== 'observation' && !aujourdhui.some((e) => e.type === 'arrivee')) throw conflit("Enregistrer d'abord l'arrivée de l'enfant.");
      if (b.type === 'depart' && aujourdhui.some((e) => e.type === 'depart')) throw conflit('Le départ est déjà enregistré.');
      if (b.type === 'repas' && !REPAS.includes(b.valeur ?? '')) throw invalide('Quantité de repas inconnue.');
      if (b.type === 'humeur' && !HUMEURS.includes(b.valeur ?? '')) throw invalide('Humeur inconnue.');
      if (b.type === 'sieste_fin' && !aujourdhui.some((e) => e.type === 'sieste_debut')) throw conflit("Aucune sieste n'est en cours.");
      if (b.type === 'depart') {
        const e = ctx.db.eleves.find((x) => x.id === b.eleveId)!;
        if (!b.personne || !e.personnesAutorisees.some((p) => p.nom === b.personne)) throw invalide("La personne qui récupère l'enfant doit figurer parmi les personnes autorisées.");
      }
      if ((b.type === 'soin' || b.type === 'observation') && !b.valeur?.trim()) throw invalide('Décrire le soin ou l\'observation.');
      const valeurs: Partial<Record<TypeEvenementCreche, string>> = { arrivee: 'Arrivée', depart: 'Départ', change: 'Change', sieste_debut: 'Début de sieste', sieste_fin: 'Réveil', biberon: b.valeur ?? '' };
      const e: EvenementCreche = { id: ctx.id('ev-cr'), eleveId: b.eleveId, date, heure: ctx.maintenant.slice(11, 16), type: b.type, valeur: valeurs[b.type] ?? b.valeur!.trim(), detail: b.detail, personne: b.personne, auteurId: ctx.membre!.id };
      ctx.db.evenementsCreche.push(e);
      if (b.type === 'soin') {
        const el = ctx.db.eleves.find((x) => x.id === b.eleveId)!;
        ctx.notifierFamille(b.eleveId, 'Journal crèche', `Kalanblown : ${el.prenom} a reçu un soin (${e.valeur}) à ${e.heure}.`, { seulementPrincipal: true });
      }
      return journal(ctx, c);
    },
  },
  {
    methode: 'POST',
    motif: '/journal/activite',
    handler: (ctx) => {
      const b = ctx.body as { classeId: string; libelle: string; heure?: string };
      const c = classe(ctx, b.classeId, 'creche', 'gerer');
      if (!b.libelle?.trim()) throw invalide("Nommer l'activité.");
      const heure = b.heure && /^\d{2}:\d{2}$/.test(b.heure) ? b.heure : ctx.maintenant.slice(11, 16);
      for (const id of elevesDeClasse(ctx.db, c.id)) ctx.db.evenementsCreche.push({ id: ctx.id('ev-cr'), eleveId: id, date: ctx.aujourdhui, heure, type: 'activite', valeur: b.libelle.trim(), auteurId: ctx.membre!.id });
      return journal(ctx, c);
    },
  },
  {
    methode: 'POST',
    motif: '/journal/diffusion',
    handler: (ctx) => {
      const b = ctx.body as { classeId: string; message: string };
      const c = classe(ctx, b.classeId, 'creche', 'gerer');
      if (!b.message?.trim()) throw invalide('Écrire un message.');
      const presents = journal(ctx, c).enfants.filter((e) => e.statut !== 'absent');
      for (const e of presents) ctx.notifierFamille(e.eleveId, 'Journal crèche', `${c.nom} : ${b.message.trim()}`, { seulementPrincipal: true });
      ctx.journaliser('Message aux familles (crèche)', `${c.nom} · ${presents.length} familles`);
      return { envoyes: presents.length };
    },
  },
  {
    methode: 'GET',
    motif: '/developpement',
    handler: (ctx) => {
      const cycle = (ctx.query.get('cycle') ?? 'creche') as 'creche' | 'maternelle';
      if (cycle !== 'creche' && cycle !== 'maternelle') throw invalide('Cycle inconnu.');
      const liste = classesAccessibles(ctx, cycle);
      if (!liste.length) throw refuse('Aucun groupe accessible.');
      const c = ctx.query.get('classeId') ? classe(ctx, ctx.query.get('classeId'), cycle, 'consulter') : liste[0];
      return developpement(ctx, c, ctx.query.get('periodeId'));
    },
  },
  {
    methode: 'PUT',
    motif: '/developpement',
    handler: (ctx) => {
      const b = ctx.body as { eleveId: string; periodeId: string; domaine: string; niveau: NiveauDeveloppement; observation?: string };
      const ins = ctx.db.inscriptions.find((i) => i.eleveId === b.eleveId && i.active);
      const c = ins ? ctx.db.classes.find((x) => x.id === ins.classeId) : undefined;
      if (!c || (c.cycle !== 'creche' && c.cycle !== 'maternelle')) throw introuvable('Enfant introuvable');
      classe(ctx, c.id, c.cycle, 'gerer');
      if (!NIVEAUX.includes(b.niveau)) throw invalide('Niveau inconnu.');
      if (!ctx.db.parametres.domainesDeveloppement.includes(b.domaine)) throw invalide('Domaine inconnu.');
      const periode = periodeDe(ctx.db, b.periodeId);
      let x = ctx.db.developpement.find((d) => d.eleveId === b.eleveId && d.periodeId === periode.id && d.domaine === b.domaine);
      if (!x) {
        x = { id: ctx.id('dev'), eleveId: b.eleveId, periodeId: periode.id, domaine: b.domaine, niveau: b.niveau, observation: '', auteurId: ctx.membre!.id };
        ctx.db.developpement.push(x);
      }
      x.niveau = b.niveau;
      if (b.observation !== undefined) x.observation = b.observation;
      x.auteurId = ctx.membre!.id;
      return developpement(ctx, c, periode.id);
    },
  },
  {
    methode: 'GET',
    motif: '/developpement/eleve/:id',
    handler: (ctx): DeveloppementEleveDto => {
      const id = ctx.params['id'];
      const ins = ctx.db.inscriptions.find((i) => i.eleveId === id && i.active);
      const c = ins ? ctx.db.classes.find((x) => x.id === ins.classeId) : undefined;
      if (!c) throw introuvable('Enfant introuvable');
      ctx.exigerSurCycle('pedagogie', 'consulter', c.cycle);
      const periodes = ctx.db.periodes.map(dtoPeriode);
      return {
        eleveId: id,
        periodes,
        domaines: ctx.db.parametres.domainesDeveloppement.map((d) => ({
          domaine: d,
          niveaux: ctx.db.developpement.filter((x) => x.eleveId === id && x.domaine === d).map((x) => ({ periode: x.periodeId, niveau: x.niveau, observation: x.observation })),
        })),
      };
    },
  },
];
