import { ReglesParamDto, LigneMatiereParamDto, LigneNiveauDto, MatieresParamDto, NotationParamDto, PeriodeParamDto } from '../../../util-modeles/dto';
import { Etablissement, FormuleMoyenne, Parametres, ParametresNotation } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide } from '../erreurs';
import { nomMembre } from '../service-bulletins';

const EVALUATION: Record<string, string> = {
  creche: 'Journal et développement',
  maternelle: 'Par domaine (sans note)',
  primaire: 'Sur 20 avec coefficients',
  college: 'Sur 20 avec coefficients',
  lycee: 'Sur 20 avec coefficients et séries',
};
const EN_DATE = /^\d{4}-\d{2}-\d{2}$/;

function ecrire(ctx: Contexte): void {
  ctx.exiger('parametres', 'gerer', 'global');
}
function lire(ctx: Contexte): void {
  ctx.exiger('parametres', 'consulter', 'global');
}

function ligneMatieres(ctx: Contexte, niveauId: string): LigneMatiereParamDto[] {
  const db = ctx.db;
  const classe = db.classes.find((c) => c.niveauId === niveauId);
  return db.matieresNiveau
    .filter((m) => m.niveauId === niveauId)
    .map((m) => {
      const aff = classe ? db.affectations.find((a) => a.classeId === classe.id && a.matiereId === m.matiereId) : undefined;
      return {
        id: m.id,
        matiereId: m.matiereId,
        nom: db.matieres.find((x) => x.id === m.matiereId)?.nom ?? m.matiereId,
        coefficient: m.coefficient,
        heures: m.heures,
        enseignant: nomMembre(db, aff?.membreId ?? classe?.titulaireId),
        noteSur: m.noteSur,
        compteComposition: m.compteComposition,
        serie: m.serie,
      };
    });
}

function matieresParam(ctx: Contexte, niveauId: string): MatieresParamDto {
  const db = ctx.db;
  const niveaux = [...db.niveaux].sort((a, b) => a.ordre - b.ordre).filter((n) => ['primaire', 'college', 'lycee'].includes(n.cycle));
  const lignes = ligneMatieres(ctx, niveauId);
  return {
    niveaux: niveaux.map((n) => ({ id: n.id, libelle: n.libelle, cycle: n.cycle })),
    niveauId,
    totalCoefficients: lignes.reduce((s, l) => s + l.coefficient, 0),
    lignes,
    catalogue: db.matieres.map((m) => ({ id: m.id, nom: m.nom })),
  };
}

function notationParam(ctx: Contexte): NotationParamDto {
  const db = ctx.db;
  const annee = db.annees.find((a) => a.active) ?? db.annees[0];
  const auj = ctx.aujourdhui;
  const periodes: PeriodeParamDto[] = db.periodes
    .filter((p) => p.anneeId === annee.id)
    .sort((a, b) => a.ordre - b.ordre)
    .map((p) => ({ id: p.id, libelle: p.libelle, debut: p.debut, fin: p.fin, clotureNotes: p.clotureNotes, conseil: p.conseil, remiseBulletins: p.remiseBulletins, statut: auj < p.debut ? 'a_venir' : auj > p.fin ? 'terminee' : 'en_cours' }));
  return { anneeLibelle: annee.libelle, rentree: annee.debut, finCours: annee.fin, periodes, notation: db.parametres.notation };
}

function validerNotation(n: ParametresNotation): void {
  if (!['A', 'B', 'C'].includes(n.formule)) throw invalide('Formule de moyenne inconnue.');
  if (!Number.isInteger(n.decimales) || n.decimales < 0 || n.decimales > 3) throw invalide('Le nombre de décimales doit être compris entre 0 et 3.');
  const m = n.mentions;
  for (const v of [m.felicitations, m.tableauHonneur, m.encouragements, m.avertissement]) if (typeof v !== 'number' || v < 0 || v > 20) throw invalide('Les seuils de mention sont compris entre 0 et 20.');
  if (!(m.felicitations > m.tableauHonneur && m.tableauHonneur > m.encouragements)) throw invalide("Les seuils doivent décroître : félicitations > tableau d'honneur > encouragements.");
  if (m.avertissement >= m.encouragements) throw invalide("Le seuil d'avertissement doit être inférieur à celui des encouragements.");
  if (n.seuilPassage < 0 || n.seuilPassage > 20) throw invalide('Le seuil de passage est compris entre 0 et 20.');
}

export const ROUTES_PARAMETRES: Route[] = [
  {
    methode: 'GET',
    motif: '/parametres/etablissement',
    handler: (ctx) => {
      lire(ctx);
      return ctx.db.etablissement;
    },
  },
  {
    methode: 'PUT',
    motif: '/parametres/etablissement',
    handler: (ctx) => {
      ecrire(ctx);
      const b = ctx.body as Partial<Etablissement>;
      if (b.nom !== undefined && !b.nom.trim()) throw invalide("Le nom de l'établissement est obligatoire.");
      if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) throw invalide("L'adresse e-mail n'est pas valide.");
      const e = ctx.db.etablissement;
      for (const k of ['nom', 'nomCourt', 'statut', 'numeroAutorisation', 'ae', 'cap', 'commune', 'quartier', 'telephone', 'email', 'devise', 'expediteurSms', 'whatsapp'] as const) {
        if (b[k] !== undefined) (e[k] as string) = b[k] as string;
      }
      ctx.journaliser('Établissement modifié', e.nom);
      return e;
    },
  },
  {
    methode: 'GET',
    motif: '/parametres/niveaux',
    handler: (ctx): LigneNiveauDto[] => {
      lire(ctx);
      const db = ctx.db;
      return [...db.niveaux]
        .sort((a, b) => a.ordre - b.ordre)
        .map((n) => {
          const classes = db.classes.filter((c) => c.niveauId === n.id);
          const ids = new Set(classes.map((c) => c.id));
          return {
            id: n.id,
            cycle: n.cycle,
            libelle: n.libelle,
            classes: classes.length,
            eleves: db.inscriptions.filter((i) => i.active && ids.has(i.classeId)).length,
            evaluation: EVALUATION[n.cycle],
            examen: n.examen ?? '—',
            ageMin: n.ageMin,
            actif: n.actif !== false,
          };
        });
    },
  },
  {
    methode: 'PUT',
    motif: '/parametres/niveaux/:id',
    handler: (ctx) => {
      ecrire(ctx);
      const n = ctx.db.niveaux.find((x) => x.id === ctx.params['id']);
      if (!n) throw introuvable('Niveau introuvable');
      const b = ctx.body as { actif?: boolean; ageMin?: number };
      if (b.actif === false) {
        const eleves = ctx.db.inscriptions.filter((i) => i.active && ctx.db.classes.some((c) => c.id === i.classeId && c.niveauId === n.id)).length;
        if (eleves > 0) throw conflit(`Impossible de désactiver « ${n.libelle} » : ${eleves} élève(s) y sont inscrits.`);
      }
      if (b.actif !== undefined) n.actif = b.actif;
      if (b.ageMin !== undefined) n.ageMin = b.ageMin;
      ctx.journaliser(b.actif === false ? 'Niveau désactivé' : 'Niveau modifié', n.libelle);
      return { ok: true };
    },
  },
  {
    methode: 'GET',
    motif: '/parametres/matieres',
    handler: (ctx) => {
      lire(ctx);
      const niveauId = ctx.query.get('niveauId') ?? ctx.db.niveaux.find((n) => n.cycle === 'primaire')!.id;
      if (!ctx.db.niveaux.some((n) => n.id === niveauId)) throw introuvable('Niveau introuvable');
      return matieresParam(ctx, niveauId);
    },
  },
  {
    methode: 'PUT',
    motif: '/parametres/matieres/:id',
    handler: (ctx) => {
      ecrire(ctx);
      const m = ctx.db.matieresNiveau.find((x) => x.id === ctx.params['id']);
      if (!m) throw introuvable('Matière introuvable');
      const b = ctx.body as { coefficient?: number; heures?: number; noteSur?: number; compteComposition?: boolean };
      if (b.coefficient !== undefined && (!Number.isInteger(b.coefficient) || b.coefficient < 1 || b.coefficient > 10)) throw invalide('Le coefficient est un entier compris entre 1 et 10.');
      if (b.heures !== undefined && (b.heures < 0 || b.heures > 20)) throw invalide("Le volume horaire est compris entre 0 et 20 heures par semaine.");
      if (b.noteSur !== undefined && ![10, 20, 40].includes(b.noteSur)) throw invalide('La note est sur 10, 20 ou 40.');
      const nom = ctx.db.matieres.find((x) => x.id === m.matiereId)?.nom ?? m.matiereId;
      const ancien = `coef. ${m.coefficient}`;
      Object.assign(m, Object.fromEntries(Object.entries(b).filter(([k, v]) => ['coefficient', 'heures', 'noteSur', 'compteComposition'].includes(k) && v !== undefined)));
      ctx.journaliser('Coefficient modifié', nom, ancien, `coef. ${m.coefficient}`);
      return matieresParam(ctx, m.niveauId);
    },
  },
  {
    methode: 'POST',
    motif: '/parametres/matieres',
    handler: (ctx) => {
      ecrire(ctx);
      const b = ctx.body as { niveauId: string; matiereId?: string; nom?: string; coefficient?: number; heures?: number };
      const db = ctx.db;
      if (!db.niveaux.some((n) => n.id === b.niveauId)) throw introuvable('Niveau introuvable');
      let matiereId = b.matiereId;
      if (!matiereId) {
        const nom = (b.nom ?? '').trim();
        if (!nom) throw invalide('Le nom de la matière est obligatoire.');
        const existante = db.matieres.find((x) => x.nom.toLowerCase() === nom.toLowerCase());
        matiereId = existante?.id ?? ctx.id('mat');
        if (!existante) db.matieres.push({ id: matiereId, nom, abrege: nom.slice(0, 4) });
      }
      if (db.matieresNiveau.some((m) => m.niveauId === b.niveauId && m.matiereId === matiereId)) throw conflit('Cette matière existe déjà pour ce niveau.');
      const coef = b.coefficient ?? 1;
      if (!Number.isInteger(coef) || coef < 1 || coef > 10) throw invalide('Le coefficient est un entier compris entre 1 et 10.');
      db.matieresNiveau.push({ id: ctx.id('mn'), niveauId: b.niveauId, matiereId, coefficient: coef, heures: b.heures ?? 2, noteSur: 20, compteComposition: true });
      ctx.journaliser('Matière ajoutée', db.matieres.find((x) => x.id === matiereId)!.nom, undefined, `coef. ${coef}`);
      return matieresParam(ctx, b.niveauId);
    },
  },
  {
    methode: 'DELETE',
    motif: '/parametres/matieres/:id',
    handler: (ctx) => {
      ecrire(ctx);
      const db = ctx.db;
      const i = db.matieresNiveau.findIndex((x) => x.id === ctx.params['id']);
      if (i < 0) throw introuvable('Matière introuvable');
      const m = db.matieresNiveau[i];
      const classes = new Set(db.classes.filter((c) => c.niveauId === m.niveauId).map((c) => c.id));
      if (db.evaluations.some((e) => classes.has(e.classeId) && e.matiereId === m.matiereId)) throw conflit('Des notes existent pour cette matière : elle ne peut plus être retirée du niveau.');
      db.matieresNiveau.splice(i, 1);
      ctx.journaliser('Matière retirée', db.matieres.find((x) => x.id === m.matiereId)?.nom ?? m.matiereId);
      return matieresParam(ctx, m.niveauId);
    },
  },
  {
    methode: 'GET',
    motif: '/parametres/notation',
    handler: (ctx) => {
      lire(ctx);
      return notationParam(ctx);
    },
  },
  {
    methode: 'PUT',
    motif: '/parametres/notation',
    handler: (ctx) => {
      ecrire(ctx);
      const b = ctx.body as { notation?: Partial<ParametresNotation>; periodes?: Partial<PeriodeParamDto>[] };
      if (b.notation) {
        const n = { ...ctx.db.parametres.notation, ...b.notation, mentions: { ...ctx.db.parametres.notation.mentions, ...b.notation.mentions } } as ParametresNotation;
        validerNotation(n);
        if (n.formule !== ctx.db.parametres.notation.formule) ctx.journaliser('Formule de moyenne modifiée', 'Notation', ctx.db.parametres.notation.formule, n.formule as FormuleMoyenne);
        ctx.db.parametres.notation = n;
      }
      for (const p of b.periodes ?? []) {
        const cible = ctx.db.periodes.find((x) => x.id === p.id);
        if (!cible) throw introuvable('Période introuvable');
        const v = { ...cible, ...p };
        for (const k of ['debut', 'fin', 'clotureNotes', 'conseil', 'remiseBulletins'] as const) if (!EN_DATE.test(v[k])) throw invalide(`Date invalide pour ${cible.libelle}.`);
        if (!(v.debut < v.clotureNotes && v.clotureNotes <= v.conseil && v.conseil <= v.remiseBulletins && v.remiseBulletins <= v.fin)) throw invalide(`${cible.libelle} : l'ordre début < clôture des notes < conseil < remise < fin n'est pas respecté.`);
        for (const k of ['debut', 'fin', 'clotureNotes', 'conseil', 'remiseBulletins'] as const) cible[k] = v[k];
      }
      ctx.journaliser('Périodes et notation modifiées', 'Paramètres');
      return notationParam(ctx);
    },
  },
  {
    methode: 'GET',
    motif: '/parametres/regles',
    handler: (ctx): ReglesParamDto => {
      lire(ctx);
      return regles(ctx);
    },
  },
  {
    methode: 'PUT',
    motif: '/parametres/regles',
    handler: (ctx): ReglesParamDto => {
      ecrire(ctx);
      const b = ctx.body as { [K in keyof ReglesParamDto]?: Partial<ReglesParamDto[K]> };
      const p = ctx.db.parametres;
      const avant = JSON.stringify(regles(ctx));
      const suivant = {} as ReglesParamDto;
      for (const g of GROUPES) (suivant as unknown as Record<string, unknown>)[g] = { ...p[g], ...(b[g] ?? {}) };
      validerRegles(suivant);
      for (const g of GROUPES) (p as unknown as Record<string, unknown>)[g] = suivant[g];
      if (JSON.stringify(regles(ctx)) !== avant) ctx.journaliser('Règles de gestion modifiées', 'Paramètres', avant.length > 200 ? undefined : avant);
      return regles(ctx);
    },
  },
];

const GROUPES = ['finances', 'presences', 'admissions', 'classes', 'documents', 'communication', 'session'] as const satisfies readonly (keyof Parametres)[];

function regles(ctx: Contexte): ReglesParamDto {
  const p = ctx.db.parametres;
  return { finances: p.finances, presences: p.presences, admissions: p.admissions, classes: p.classes, documents: p.documents, communication: p.communication, session: p.session };
}

function entier(v: unknown, min: number, max: number, libelle: string): void {
  if (typeof v !== 'number' || !Number.isFinite(v) || !Number.isInteger(v) || v < min || v > max) throw invalide(`${libelle} : un entier entre ${min} et ${max} est attendu.`);
}

function validerRegles(r: ReglesParamDto): void {
  entier(r.finances.joursImpaye, 0, 90, "Délai avant impayé (jours)");
  if (typeof r.finances.remiseFratrieTaux !== 'number' || r.finances.remiseFratrieTaux < 0 || r.finances.remiseFratrieTaux > 50) throw invalide('Remise fratrie : un taux entre 0 et 50 % est attendu.');
  entier(r.finances.expirationMobileMinutes, 1, 120, 'Expiration Mobile Money (minutes)');
  if (!Array.isArray(r.finances.relances) || r.finances.relances.length > 6 || r.finances.relances.some((j) => !Number.isInteger(j) || j < -30 || j > 90)) throw invalide('Relances : jusqu’à 6 jours entiers entre -30 et 90 sont attendus.');
  entier(r.presences.delaiAppelMinutes, 5, 240, "Délai de l'appel (minutes)");
  entier(r.presences.delaiRelanceHeures, 1, 72, 'Délai de relance (heures)');
  entier(r.presences.seuilAbsences, 1, 30, "Seuil d'absences");
  if (!/^\d{2}:\d{2}$/.test(r.presences.heureAlerteCreche)) throw invalide("Heure d'alerte de la crèche : format HH:MM attendu.");
  entier(r.admissions.delaiAbandonJours, 7, 365, "Délai d'abandon d'un dossier (jours)");
  entier(r.classes.seuilPresqueComplet, 50, 100, 'Seuil « presque complète » (%)');
  entier(r.documents.alerteExpirationJours, 1, 365, "Alerte d'expiration des documents (jours)");
  entier(r.communication.replisSmsHeures, 1, 72, 'Repli SMS (heures)');
  if (!/^\d{2}:\d{2}$/.test(r.communication.nonEnvoiDebut) || !/^\d{2}:\d{2}$/.test(r.communication.nonEnvoiFin)) throw invalide("Plage de non-envoi : format HH:MM attendu.");
  entier(r.session.inactiviteMinutes, 5, 480, "Inactivité avant déconnexion (minutes)");
}
