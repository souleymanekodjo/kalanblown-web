import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { map, of, tap } from 'rxjs';
import { DescripteurMs, EspaceApp, SessionApp } from '@shared/ms/descripteur';
import { AuthApi } from './data-access/api/auth-api';
import { Referentiel } from './data-access/stores/referentiel';
import { Utilisateur } from './data-access/stores/utilisateur';
import { construireMenu } from './menu/menu';
import { libelleEspace, EspaceCode, estEspace } from './util-modeles/cycles';
import { SessionDto } from './util-modeles/dto';

const COULEUR_ESPACE: Record<string, string> = {
  creche: '--kb-creche',
  maternelle: '--kb-maternelle',
  primaire: '--kb-primaire-cycle',
  college: '--kb-college',
  lycee: '--kb-lycee',
};

const versSession = (s: SessionDto): SessionApp => ({
  token: s.token,
  nom: s.membre.nom,
  prenom: s.membre.prenom,
  libelleRole: s.fonction.libelle,
  donnees: s,
});

/** Descripteur du micro-service Scolarité : à appeler en contexte d'injection (fournisseur de MICROSERVICE). */
export function fournirDescripteurScolarite(): DescripteurMs {
  const http = inject(HttpClient);
  const auth = inject(AuthApi);
  const utilisateur = inject(Utilisateur);
  const referentiel = inject(Referentiel);

  const ouvrir = (s: SessionDto): SessionApp => {
    utilisateur.definir(s);
    return versSession(s);
  };
  const espaceInitial = (): EspaceCode => {
    const { espaces } = utilisateur.espaces();
    const dernier = utilisateur.membre()?.dernierEspace;
    if (dernier && estEspace(dernier) && espaces.includes(dernier)) return dernier;
    return espaces[0] ?? 'global';
  };

  return {
    id: 'scolarite',
    libelle: 'Kalanblown · Scolarité',
    racine: '',
    connexion: (identifiant, motDePasse) => auth.connexion(identifiant, motDePasse).pipe(map(ouvrir)),
    restaurer: () => auth.session().pipe(map(ouvrir)),
    comptesDemo: () => auth.comptesDemo(),
    espaces: () => {
      const { espaces, verrouille } = utilisateur.espaces();
      const effectifs = new Map<string, number>();
      for (const c of referentiel.classes()) effectifs.set(c.cycle, (effectifs.get(c.cycle) ?? 0) + (referentiel.effectifs()[c.id] ?? 0));
      const liste: EspaceApp[] = espaces.map((code) => ({
        code,
        libelle: libelleEspace(code),
        detail: code === 'global' ? 'tous les cycles' : `${effectifs.get(code) ?? 0} élèves`,
        couleur: COULEUR_ESPACE[code],
      }));
      return { espaces: liste, verrouille };
    },
    espaceInitial,
    libelleEspace: (code) => (estEspace(code) ? libelleEspace(code) : code),
    menu: (_session, espace) => {
      const a = utilisateur.acces();
      return a && estEspace(espace) ? construireMenu(a, espace) : [];
    },
    compteurs: () => auth.compteurs().pipe(map((c) => ({ ...c }) as Record<string, number>)),
    notifications: () => auth.notifications(),
    marquerNotificationLue: (id) => auth.notificationLue(id),
    marquerToutesLues: () => auth.toutesLues(),
    rechercher: (terme) => (terme.trim().length < 2 ? of([]) : http.get<never[]>('/api/recherche', { params: { q: terme } })),
    initialiser: () => referentiel.charger().pipe(tap(() => void 0)),
    contexte: () => ({ annee: referentiel.annee()?.libelle ?? '', periode: referentiel.periodeCourante()?.libelle ?? '', maintenant: referentiel.maintenant() }),
    memoriserEspace: (espace) => void auth.memoriserEspace(espace).subscribe(),
    accueil: () => `/${espaceInitial()}/tableau-de-bord`,
    panneauDemo: () => import('./ui/panneau-demo').then((m) => m.PanneauDemo),
  };
}
