import { ContexteAcces, droitDomaine, espacesProposes, nombreAjustements, perimetre } from '../../../util-acces/acces';
import { DOMAINES, Domaine, Fonction, Membre, NiveauDroit, PERMISSIONS, Permission } from '../../../util-modeles/acces';
import { CYCLE_CODES, CycleCode, libelleCycle, libelleEspace } from '../../../util-modeles/cycles';
import { EntreeAuditDto, EquipeDto, FicheMembreDto, FonctionDto, MembreListeDto } from '../../../util-modeles/dto';
import { normaliserTelephone } from '@shared/utils/format';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { nomMembre } from '../service-bulletins';

const NIVEAUX: NiveauDroit[] = ['aucun', 'consulter', 'gerer'];

const acces = (ctx: Contexte, m: Membre): ContexteAcces => ({ membre: m, fonction: ctx.db.fonctions.find((f) => f.id === m.fonctionId)!, cyclesActifs: ctx.db.cyclesConfig.filter((c) => c.actif).map((c) => c.code) });

function fonctionDto(ctx: Contexte, f: Fonction): FonctionDto {
  return { id: f.id, libelle: f.libelle, type: f.type, droits: { ...f.droits }, permissions: [...f.permissions], systeme: f.systeme, nbMembres: ctx.db.membres.filter((m) => m.fonctionId === f.id).length };
}

function accesPrincipaux(f: Fonction): string {
  const g = DOMAINES.filter((d) => f.droits[d.code] === 'gerer').map((d) => d.libelle);
  if (g.length) return g.length > 3 ? `${g.slice(0, 3).join(', ')} +${g.length - 3}` : g.join(', ');
  const c = DOMAINES.filter((d) => f.droits[d.code] === 'consulter').map((d) => d.libelle);
  return c.length ? `Consultation : ${c.slice(0, 2).join(', ')}${c.length > 2 ? '…' : ''}` : 'Aucun accès';
}

function membreDto(ctx: Contexte, m: Membre): MembreListeDto {
  const a = acces(ctx, m);
  return {
    id: m.id,
    nom: m.nom,
    prenom: m.prenom,
    fonctionId: m.fonctionId,
    fonctionLibelle: a.fonction.libelle,
    typeFonction: a.fonction.type,
    perimetre: perimetre(a),
    acces: accesPrincipaux(a.fonction),
    derniereConnexion: m.derniereConnexion,
    statut: m.statut,
    ajustements: nombreAjustements(m),
    invitationEnvoyeeLe: m.invitationEnvoyeeLe,
  };
}

const peutGererEquipe = (ctx: Contexte): boolean => ctx.perimetre.some((c) => ctx.peutSurCycle('equipe', 'gerer', c));

const directionsActives = (ctx: Contexte): Membre[] => ctx.db.membres.filter((m) => m.fonctionId === 'fn-direction' && m.statut === 'actif');
const dernierDirection = (ctx: Contexte, m: Membre): boolean => m.fonctionId === 'fn-direction' && m.statut === 'actif' && directionsActives(ctx).length <= 1;

function lire(ctx: Contexte, id: string): Membre {
  const m = ctx.db.membres.find((x) => x.id === id);
  if (!m) throw introuvable('Membre introuvable');
  return m;
}

function audit(ctx: Contexte, e: { id: string; dateHeure: string; membreId: string; action: string; objet: string; ancien?: string; nouveau?: string }): EntreeAuditDto {
  return { id: e.id, dateHeure: e.dateHeure, membre: e.membreId === 'systeme' ? 'Système' : nomMembre(ctx.db, e.membreId), action: e.action, objet: e.objet, ancien: e.ancien, nouveau: e.nouveau };
}

function validerPerimetre(f: Fonction, perimetreDemande: CycleCode[] | undefined): CycleCode[] {
  if (f.type === 'globale') return [];
  const p = (perimetreDemande ?? []).filter((c) => CYCLE_CODES.includes(c));
  if (!p.length) throw invalide('Choisir au moins un cycle accessible.');
  return [...new Set(p)];
}

function exigerSensible(ctx: Contexte, domaines: string[], permissions: string[]): void {
  const sensible = domaines.some((d) => d === 'equipe' || d === 'parametres') || permissions.includes('equipe.fonctions');
  if (sensible && !ctx.aPermission('equipe.fonctions')) throw refuse("Donner un accès à l'équipe ou aux paramètres est réservé à la direction.");
}

function fiche(ctx: Contexte, m: Membre): FicheMembreDto {
  const db = ctx.db;
  const a = acces(ctx, m);
  const cycles = perimetre(a);
  const base = membreDto(ctx, m);
  const matrice = DOMAINES.map((d) => ({
    domaine: d.code,
    libelle: d.libelle,
    cycles: cycles.map((cy) => ({ cycle: cy, niveau: droitDomaine(a, d.code, cy), ajuste: m.ajustements.some((x) => x.domaine === d.code && (x.cycle === cy || x.cycle === '*')) })),
  }));
  const classes = db.affectations
    .filter((x) => x.membreId === m.id)
    .map((x) => {
      const c = db.classes.find((y) => y.id === x.classeId);
      return c ? { libelle: c.nom, cycle: c.cycle, role: x.role === 'principal' ? 'professeur principal' : x.role === 'titulaire' ? 'titulaire' : 'enseignant', matiere: db.matieres.find((y) => y.id === x.matiereId)?.nom } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  for (const c of db.classes.filter((x) => x.titulaireId === m.id && !classes.some((y) => y.libelle === x.nom))) classes.push({ libelle: c.nom, cycle: c.cycle, role: 'titulaire', matiere: undefined });
  const esp = espacesProposes(a);
  return {
    membre: { ...base, telephone: m.telephone, email: m.email, creeLe: m.creeLe },
    fonction: fonctionDto(ctx, a.fonction),
    cycles,
    matrice,
    permissions: PERMISSIONS.map((p) => {
      const enFonction = a.fonction.permissions.includes(p.code);
      const origine = m.permissionsRetirees.includes(p.code) ? 'retrait' : m.permissionsAjoutees.includes(p.code) ? 'ajout' : enFonction ? 'fonction' : 'aucune';
      return { code: p.code, libelle: p.libelle, actif: origine === 'ajout' || origine === 'fonction', origine };
    }),
    ajustements: m.ajustements.map((x) => ({ cycle: x.cycle === '*' ? 'Tous les cycles' : libelleCycle(x.cycle), domaine: x.domaine, libelle: DOMAINES.find((d) => d.code === x.domaine)?.libelle ?? x.domaine, niveau: x.niveau, auteur: nomMembre(db, x.auteurId), date: x.date })),
    classes,
    espaces: esp.espaces.map((e) => libelleEspace(e)),
    activite: db.audit.filter((e) => e.membreId === m.id).slice(0, 30).map((e) => audit(ctx, e)),
    peutModifier: ctx.membre!.id !== m.id && peutGererEquipe(ctx) && (m.fonctionId !== 'fn-direction' || ctx.aPermission('equipe.fonctions')),
    estMoi: ctx.membre!.id === m.id,
    dernierDirection: dernierDirection(ctx, m),
  };
}

export const ROUTES_EQUIPE: Route[] = [
  {
    methode: 'GET',
    motif: '/equipe',
    handler: (ctx): EquipeDto => {
      ctx.exiger('equipe', 'consulter', 'global');
      const membres = ctx.db.membres.map((m) => membreDto(ctx, m));
      return {
        membres,
        resume: {
          total: membres.length,
          globales: membres.filter((m) => m.typeFonction === 'globale').length,
          plusieursCycles: membres.filter((m) => m.typeFonction === 'cycle' && m.perimetre.length > 1).length,
          invitations: membres.filter((m) => m.statut === 'invitation').map((m) => `${m.prenom} ${m.nom}`),
        },
        peutGerer: peutGererEquipe(ctx),
        peutFonctions: ctx.aPermission('equipe.fonctions'),
      };
    },
  },
  {
    methode: 'GET',
    motif: '/equipe/fonctions',
    handler: (ctx) => {
      ctx.exiger('equipe', 'consulter', 'global');
      return ctx.db.fonctions.map((f) => fonctionDto(ctx, f));
    },
  },
  {
    methode: 'GET',
    motif: '/equipe/audit',
    handler: (ctx) => {
      ctx.exiger('equipe', 'consulter', 'global');
      return ctx.db.audit.slice(0, 500).map((e) => audit(ctx, e));
    },
  },
  {
    methode: 'GET',
    motif: '/equipe/membres/:id',
    handler: (ctx) => {
      ctx.exiger('equipe', 'consulter', 'global');
      return fiche(ctx, lire(ctx, ctx.params['id']));
    },
  },
  {
    methode: 'POST',
    motif: '/equipe/membres',
    handler: (ctx) => {
      ctx.exiger('equipe', 'gerer', 'global');
      const b = ctx.body as { nom: string; prenom: string; telephone: string; email?: string; fonctionId: string; perimetre?: CycleCode[]; inviter?: boolean };
      if (!b.nom?.trim() || !b.prenom?.trim()) throw invalide('Renseigner le nom et le prénom.');
      const tel = normaliserTelephone(b.telephone ?? '');
      if (!tel) throw invalide('Numéro de téléphone invalide (format +223 70 00 00 00).');
      if (ctx.db.membres.some((m) => normaliserTelephone(m.telephone) === tel)) throw conflit('Ce numéro correspond déjà à un membre : un seul compte par personne.');
      const f = ctx.db.fonctions.find((x) => x.id === b.fonctionId);
      if (!f) throw invalide('Choisir une fonction.');
      if (f.id === 'fn-direction' && !ctx.aPermission('equipe.fonctions')) throw refuse('Ajouter un membre de la direction est réservé à la direction.');
      const p = validerPerimetre(f, b.perimetre);
      const m: Membre = {
        id: ctx.id('mb'),
        nom: b.nom.trim(),
        prenom: b.prenom.trim(),
        telephone: tel,
        email: b.email?.trim() || undefined,
        fonctionId: f.id,
        perimetre: p,
        statut: b.inviter === false ? 'actif' : 'invitation',
        ajustements: [],
        permissionsAjoutees: [],
        permissionsRetirees: [],
        invitationEnvoyeeLe: b.inviter === false ? undefined : ctx.maintenant,
        motDePasse: 'kalanblown',
        creeLe: ctx.aujourdhui,
      };
      ctx.db.membres.push(m);
      if (b.inviter !== false) ctx.envoyer({ canal: 'sms', destinataire: `${m.prenom} ${m.nom}`, telephone: tel, evenement: 'Invitation Kalanblown', contenu: `Kalanblown : ${ctx.membre!.prenom} ${ctx.membre!.nom} vous invite comme ${f.libelle}. Code de connexion : 482 913.` });
      ctx.journaliser('Membre ajouté', `${m.prenom} ${m.nom}`, undefined, f.libelle);
      return membreDto(ctx, m);
    },
  },
  {
    methode: 'PUT',
    motif: '/equipe/membres/:id',
    handler: (ctx) => {
      ctx.exiger('equipe', 'gerer', 'global');
      const m = lire(ctx, ctx.params['id']);
      if (m.id === ctx.membre!.id) throw refuse('Vous ne pouvez pas modifier vos propres droits.');
      if (m.fonctionId === 'fn-direction' && !ctx.aPermission('equipe.fonctions')) throw refuse('Modifier un membre de la direction est réservé à la direction.');
      const b = ctx.body as { fonctionId?: string; perimetre?: CycleCode[]; ajustements?: { cycle: CycleCode | '*'; domaine: Domaine; niveau: NiveauDroit }[]; permissionsAjoutees?: Permission[]; permissionsRetirees?: Permission[] };
      const fid = b.fonctionId ?? m.fonctionId;
      const f = ctx.db.fonctions.find((x) => x.id === fid);
      if (!f) throw invalide('Fonction inconnue.');
      if (fid !== m.fonctionId) {
        if (dernierDirection(ctx, m)) throw conflit("Impossible : c'est le dernier membre de la direction.");
        if (fid === 'fn-direction' && !ctx.aPermission('equipe.fonctions')) throw refuse('Attribuer la fonction Direction est réservé à la direction.');
      }
      const perimetreNouveau = validerPerimetre(f, b.perimetre ?? m.perimetre);
      const ajustements = (b.ajustements ?? m.ajustements.map((x) => ({ cycle: x.cycle, domaine: x.domaine, niveau: x.niveau }))).map((x) => {
        if (!DOMAINES.some((d) => d.code === x.domaine) || !NIVEAUX.includes(x.niveau) || (x.cycle !== '*' && !CYCLE_CODES.includes(x.cycle))) throw invalide('Ajustement de droit invalide.');
        return x;
      });
      const permsAjoutees = (b.permissionsAjoutees ?? m.permissionsAjoutees).filter((p) => PERMISSIONS.some((x) => x.code === p));
      const permsRetirees = (b.permissionsRetirees ?? m.permissionsRetirees).filter((p) => PERMISSIONS.some((x) => x.code === p));
      const avant = new Set(m.ajustements.map((x) => `${x.cycle}|${x.domaine}|${x.niveau}`));
      const nouveaux = ajustements.filter((x) => !avant.has(`${x.cycle}|${x.domaine}|${x.niveau}`));
      exigerSensible(ctx, nouveaux.map((x) => x.domaine), permsAjoutees.filter((p) => !m.permissionsAjoutees.includes(p)));
      // On ne garde que les ajustements qui diffèrent réellement de la fonction (RG-ACC-03).
      const gardes = ajustements.filter((x) => x.niveau !== f.droits[x.domaine]);
      const ancienneFonction = ctx.db.fonctions.find((x) => x.id === m.fonctionId)?.libelle;
      m.ajustements = gardes.map((x) => {
        const ancien = m.ajustements.find((y) => y.cycle === x.cycle && y.domaine === x.domaine && y.niveau === x.niveau);
        return ancien ?? { cycle: x.cycle, domaine: x.domaine, niveau: x.niveau, auteurId: ctx.membre!.id, date: ctx.aujourdhui };
      });
      m.permissionsAjoutees = permsAjoutees.filter((p) => !f.permissions.includes(p));
      m.permissionsRetirees = permsRetirees.filter((p) => f.permissions.includes(p));
      m.fonctionId = fid;
      m.perimetre = perimetreNouveau;
      ctx.journaliser('Droits modifiés', `${m.prenom} ${m.nom}`, ancienneFonction, `${f.libelle} · ${nombreAjustements(m)} ajustement(s)`);
      return fiche(ctx, m);
    },
  },
  {
    methode: 'POST',
    motif: '/equipe/membres/:id/suspendre',
    handler: (ctx) => {
      ctx.exiger('equipe', 'gerer', 'global');
      const m = lire(ctx, ctx.params['id']);
      if (m.id === ctx.membre!.id) throw refuse('Vous ne pouvez pas suspendre votre propre accès.');
      if (m.fonctionId === 'fn-direction' && !ctx.aPermission('equipe.fonctions')) throw refuse('Suspendre un membre de la direction est réservé à la direction.');
      if (m.statut === 'suspendu') throw conflit('Ce compte est déjà suspendu.');
      if (dernierDirection(ctx, m)) throw conflit("Impossible : c'est le dernier membre de la direction.");
      m.statut = 'suspendu';
      ctx.journaliser('Accès suspendu', `${m.prenom} ${m.nom}`);
      return fiche(ctx, m);
    },
  },
  {
    methode: 'POST',
    motif: '/equipe/membres/:id/reactiver',
    handler: (ctx) => {
      ctx.exiger('equipe', 'gerer', 'global');
      const m = lire(ctx, ctx.params['id']);
      if (m.statut !== 'suspendu') throw conflit("Ce compte n'est pas suspendu.");
      m.statut = 'actif';
      ctx.journaliser('Accès rétabli', `${m.prenom} ${m.nom}`);
      return fiche(ctx, m);
    },
  },
  {
    methode: 'POST',
    motif: '/equipe/membres/:id/invitation',
    handler: (ctx) => {
      ctx.exiger('equipe', 'gerer', 'global');
      const m = lire(ctx, ctx.params['id']);
      if (m.statut !== 'invitation') throw conflit("Ce membre a déjà activé son compte.");
      m.invitationEnvoyeeLe = ctx.maintenant;
      ctx.envoyer({ canal: 'sms', destinataire: `${m.prenom} ${m.nom}`, telephone: m.telephone, evenement: 'Invitation Kalanblown', contenu: 'Kalanblown : rappel de votre invitation. Code de connexion : 482 913.' });
      ctx.journaliser('Invitation renvoyée', `${m.prenom} ${m.nom}`);
      return fiche(ctx, m);
    },
  },
  {
    methode: 'PUT',
    motif: '/equipe/fonctions/:id',
    handler: (ctx) => {
      ctx.exigerPermission('equipe.fonctions', 'Modifier les fonctions est réservé à la direction.');
      const f = ctx.db.fonctions.find((x) => x.id === ctx.params['id']);
      if (!f) throw introuvable('Fonction introuvable');
      if (f.id === 'fn-direction') throw conflit('Les droits de la Direction ne peuvent pas être modifiés.');
      const b = ctx.body as { droits?: Record<string, NiveauDroit>; permissions?: Permission[]; libelle?: string };
      if (b.droits) {
        for (const d of DOMAINES) {
          const n = b.droits[d.code];
          if (n !== undefined && !NIVEAUX.includes(n)) throw invalide('Niveau de droit invalide.');
        }
      }
      if (b.libelle !== undefined && !b.libelle.trim()) throw invalide('Le nom de la fonction est obligatoire.');
      const avant = `${accesPrincipaux(f)}`;
      if (b.droits) for (const d of DOMAINES) if (b.droits[d.code]) f.droits[d.code] = b.droits[d.code];
      if (b.permissions) f.permissions = b.permissions.filter((p) => PERMISSIONS.some((x) => x.code === p));
      if (b.libelle && !f.systeme) f.libelle = b.libelle.trim();
      ctx.journaliser('Fonction modifiée', f.libelle, avant, accesPrincipaux(f));
      return fonctionDto(ctx, f);
    },
  },
  {
    methode: 'POST',
    motif: '/equipe/fonctions',
    handler: (ctx) => {
      ctx.exigerPermission('equipe.fonctions', 'Créer une fonction est réservé à la direction.');
      const b = ctx.body as { libelle: string; copieDe: string };
      if (!b.libelle?.trim()) throw invalide('Donner un nom à la fonction.');
      if (ctx.db.fonctions.some((f) => f.libelle.toLowerCase() === b.libelle.trim().toLowerCase())) throw conflit('Une fonction porte déjà ce nom.');
      const source = ctx.db.fonctions.find((f) => f.id === b.copieDe);
      if (!source) throw invalide('Choisir la fonction à copier.');
      const f: Fonction = { id: ctx.id('fn'), libelle: b.libelle.trim(), type: source.type, droits: { ...source.droits }, permissions: source.id === 'fn-direction' ? [] : [...source.permissions], systeme: false };
      ctx.db.fonctions.push(f);
      ctx.journaliser('Fonction créée', f.libelle, undefined, `copie de ${source.libelle}`);
      return fonctionDto(ctx, f);
    },
  },
  {
    methode: 'DELETE',
    motif: '/equipe/fonctions/:id',
    handler: (ctx) => {
      ctx.exigerPermission('equipe.fonctions', 'Supprimer une fonction est réservé à la direction.');
      const f = ctx.db.fonctions.find((x) => x.id === ctx.params['id']);
      if (!f) throw introuvable('Fonction introuvable');
      if (f.systeme) throw conflit('Une fonction prédéfinie ne peut pas être supprimée.');
      if (ctx.db.membres.some((m) => m.fonctionId === f.id)) throw conflit('Des membres ont cette fonction : changez-la avant de la supprimer.');
      ctx.db.fonctions = ctx.db.fonctions.filter((x) => x.id !== f.id);
      ctx.journaliser('Fonction supprimée', f.libelle);
      return { ok: true };
    },
  },
];
