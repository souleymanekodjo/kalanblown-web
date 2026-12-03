import { Contexte, Route } from '../contexte';
import { refuse, invalide } from '../erreurs';
import { BootstrapDto, SessionDto } from '../../../util-modeles/dto';
import { Membre } from '../../../util-modeles/acces';
import { Db } from '../../../util-modeles/db';
import { espacesProposes } from '../../../util-acces/acces';

const sansMotDePasse = (m: Membre): Omit<Membre, 'motDePasse'> => {
  const { motDePasse: _mdp, ...reste } = m;
  void _mdp;
  return reste;
};

function effectifs(db: Db): Record<string, number> {
  const res: Record<string, number> = {};
  for (const i of db.inscriptions) if (i.active) res[i.classeId] = (res[i.classeId] ?? 0) + 1;
  return res;
}

function bootstrap(ctx: Contexte): BootstrapDto {
  const db = ctx.db;
  const annee = db.annees.find((a) => a.active) ?? db.annees[0];
  return {
    maintenant: db.maintenant,
    etablissement: db.etablissement,
    annee,
    periodes: db.periodes,
    cyclesConfig: db.cyclesConfig,
    niveaux: db.niveaux,
    salles: db.salles,
    classes: db.classes,
    effectifs: effectifs(db),
    matieres: db.matieres,
    matieresNiveau: db.matieresNiveau,
    fonctions: db.fonctions,
    membres: db.membres.map((m) => ({
      id: m.id,
      nom: m.nom,
      prenom: m.prenom,
      fonctionId: m.fonctionId,
      fonctionLibelle: db.fonctions.find((f) => f.id === m.fonctionId)?.libelle ?? '',
      perimetre: m.perimetre,
      statut: m.statut,
    })),
    parametres: db.parametres,
  };
}

export const ROUTES_AUTH: Route[] = [
  {
    methode: 'POST',
    motif: '/auth/connexion',
    publique: true,
    handler: (ctx) => {
      const { identifiant, motDePasse } = (ctx.body ?? {}) as { identifiant?: string; motDePasse?: string };
      if (!identifiant || !motDePasse) throw invalide('Identifiant et mot de passe obligatoires');
      const id = identifiant.trim().toLowerCase();
      const m = ctx.db.membres.find((x) => x.email?.toLowerCase() === id || x.id === id || x.telephone.replace(/\s/g, '') === id.replace(/\s/g, ''));
      if (!m || m.motDePasse !== motDePasse) throw refuse('Identifiant ou mot de passe incorrect');
      if (m.statut === 'suspendu') throw refuse('Ce compte est suspendu. Contactez la direction.');
      m.derniereConnexion = ctx.maintenant;
      const fonction = ctx.db.fonctions.find((f) => f.id === m.fonctionId)!;
      const session: SessionDto = { token: m.id, membre: sansMotDePasse(m), fonction };
      ctx.db.audit.unshift({ id: ctx.id('aud'), dateHeure: ctx.maintenant, membreId: m.id, action: 'Connexion', objet: `Compte ${m.prenom} ${m.nom}` });
      return session;
    },
  },
  {
    methode: 'GET',
    motif: '/auth/session',
    handler: (ctx) => {
      const fonction = ctx.db.fonctions.find((f) => f.id === ctx.auteur.fonctionId)!;
      const session: SessionDto = { token: ctx.auteur.id, membre: sansMotDePasse(ctx.auteur), fonction };
      return { ...session, espaces: espacesProposes(ctx.acces) };
    },
  },
  { methode: 'GET', motif: '/bootstrap', handler: bootstrap },
  {
    methode: 'PUT',
    motif: '/auth/dernier-espace',
    handler: (ctx) => {
      ctx.auteur.dernierEspace = String((ctx.body as { espace?: string })?.espace ?? 'global');
      return null;
    },
  },
  {
    // Comptes de démonstration proposés sur l'écran de connexion (sans mot de passe).
    methode: 'GET',
    motif: '/auth/comptes-demo',
    publique: true,
    handler: (ctx) =>
      ctx.db.membres
        .filter((m) => m.statut === 'actif')
        .map((m) => ({ id: m.id, nom: `${m.prenom} ${m.nom}`, email: m.email ?? '', fonction: ctx.db.fonctions.find((f) => f.id === m.fonctionId)?.libelle ?? '' })),
  },
];
