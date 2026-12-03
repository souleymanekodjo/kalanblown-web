# Kalanblown — Plan d'implémentation du frontend Angular (sans backend)

| Élément | Valeur |
|---|---|
| Sources | SFD Kalanblown v1.0 (03/12/2026) ; canevas « Kalanblown · Maquettes web et mobile » (écrans web-02 à web-45, mob-01 à mob-09, dir-01 à dir-04) |
| Périmètre de ce plan | Back-office web (§ 5.1 à 5.19 du SFD). Les apps mobiles parents et direction sont en option, Passe 8 |
| Backend | **Aucun.** Un faux backend (mock) intercepte les appels HTTP. Les données de départ sont dans un fichier JSON local, les modifications sont gardées dans le navigateur |
| Gabarit d'architecture | `core/`, `shared/`, `portail/`, `ms-<domaine>/` avec `features/`, et 7 règles vérifiées par `architecture.spec.ts` |

---

## 1. Décisions techniques

| Sujet | Choix | Raison |
|---|---|---|
| Framework | Angular (dernière version stable) : composants *standalone*, **signals**, sans zone.js, nouvelle syntaxe de contrôle (`@if`, `@for`), noms de fichiers sans suffixe (`app.ts`) | Conforme au gabarit (`app.ts`, `app.config.ts`, `app.routes.ts`) |
| État | Petits *stores* faits de signals dans `data-access/` (`signal`, `computed`, `resource`/`rxResource`) | Pas de NgRx : le domaine est vaste mais les écrans restent simples. On pourra passer à `@ngrx/signals` plus tard sans toucher aux features |
| UI | Composants maison dans `shared/ui` + **Angular CDK** (overlay, a11y, focus-trap, listbox). **Pas** d'Angular Material | Les maquettes ont leur propre charte : boutons 40 px, tableaux 54 px, pastilles, couleurs des cycles. Une surcharge de Material coûterait plus cher |
| Styles | SCSS + **design tokens** en variables CSS (`shared/styles/_tokens.scss`), tirés des maquettes | Ils sont vérifiés par `charte-couleurs.spec.ts` |
| Formulaires | *Reactive Forms* typés (ou *Signal Forms* si la version les stabilise) | Inscription en 7 étapes, ajout d'un membre, paramètres |
| Tests | Vitest (unitaires et règles de calcul), `architecture.spec.ts`, `charte-couleurs.spec.ts`, Playwright pour quelques parcours de bout en bout (CU du SFD) | |
| Exports | CSV maison ; Excel avec `xlsx` (SheetJS) ; PDF du bulletin, des reçus et des attestations par impression CSS A4 (`@media print`) | ENF-11 : A4, lisible en noir et blanc |
| i18n | Français uniquement en V1 (ENF-09). Formats par une `LOCALE_ID` `fr` et des *pipes* maison (montant FCFA, téléphone +223, date JJ/MM/AAAA) | RG-ORG-07 |

---

## 2. Persistance « fichier local » : le faux backend

### 2.1 Principe

```
Composant de feature ──▶ Store (data-access) ──▶ XxxApi (HttpClient, /api/...)
                                                     │
                                  intercepteur mockBackend (data-access/mock)
                                                     │
                                       MockDb ◀── seed : assets/mock/kalanblown-db.json
                                         │
                                    IndexedDB (clé « kalanblown.db.v1 »)
```

- Les services `XxxApi` appellent de **vraies URL REST** (`/api/eleves`, `/api/appels/:id/valider`…). Le jour où un backend existe, on retire **une ligne** dans `app.config.ts` (le *provider* de l'intercepteur) : rien ne change dans les features.
- **Seed** : `src/assets/mock/kalanblown-db.json` est le « fichier data local ». Au premier lancement, ou après une réinitialisation, `MockDb` le charge puis le copie dans IndexedDB (via `idb-keyval`).
- **Persistance** : chaque écriture (POST, PUT, PATCH, DELETE) modifie `MockDb` puis est sauvegardée dans IndexedDB (sauvegarde différée de 300 ms). Un rechargement de page conserve donc toutes les saisies.
- **Pourquoi IndexedDB et non localStorage** : environ 486 élèves × 10 matières × 4 évaluations font à peu près 20 000 notes, plus les présences et le journal. On approche la limite de 5 Mo de localStorage.
- **Outils de démo**, dans *Paramètres › Données de démonstration* (visibles seulement si `environment.mock = true`) :
  - **Exporter** la base en `kalanblown-db.json`, pour figer un jeu de données ou le partager ;
  - **Importer** un fichier JSON ;
  - **Réinitialiser** depuis le seed ;
  - **Horloge simulée** (« aujourd'hui = mardi 24/11/2026 08:40 »), pour rejouer les règles temporelles : appel non fait à 30 min, absence de plus de 48 h, impayé à J+15, Mobile Money expiré au bout de 15 min.
- **Réalisme** : latence aléatoire de 150 à 400 ms ; réponses `403` avec message explicite si le droit manque (RG-ACC-07) ; `409` en cas de conflit (emploi du temps, capacité d'une classe) ; `422` en cas de validation (note hors de 0 à 20).

### 2.2 Ce que le faux backend calcule (et non le frontend des features)

Le faux backend joue le rôle du serveur. Il porte les règles « serveur » du SFD, pour que les features restent de simples consommatrices :

| Domaine | Règles exécutées dans `data-access/mock/handlers` |
|---|---|
| Admissions | Transitions de statut (§ 5.3.1), RG-ADM-03, génération du matricule RG-ELV-01 et de l'échéancier à l'inscription (RG-ADM-05) |
| Élèves | Statuts dérivés RG-ELV-02 (Impayé, Dossier incomplet, Nouvelle inscription) ; familles RG-ELV-04 |
| Présences | Taux RG-PRE-01, alertes RG-PRE-02 et 03 ; journalisation d'une modification après validation (RG-PRE-04) |
| Notes et bulletins | Moyennes § 8 (formules A, B, C), rangs avec ex æquo, mentions, verrouillage, retour à l'étape 2 (RG-NOT-02, RG-BUL-01) |
| Finances | Numérotation des reçus RG-FIN-01, affectation au plus ancien frais dû, reste à payer § 8.7, Mobile Money : « En cours » → « Validé » ou « Expiré » |
| À traiter | Tâches générées par les déclencheurs du § 5.16, qui disparaissent quand la condition n'est plus vraie |
| Audit | Écriture automatique dans le journal (EF-AUD-01) |
| Notifications | **Boîte d'envoi simulée** : chaque SMS, WhatsApp ou notification d'application que le système enverrait (§ 6) est enregistré et consultable dans un panneau de démo |
| Droits | Filtrage par périmètre et par droits (RG-ACC-01 et 02) avant chaque réponse |

Les **calculs purs** (§ 8) se trouvent dans `util-calculs/`. Le faux backend les importe **et** les features aussi, pour l'affichage instantané pendant la saisie des notes (EF-NOT-04). Un seul code, donc pas d'écart.

### 2.3 Contenu du seed

Il reprend les données des maquettes pour que l'écran corresponde au canevas :

- **Établissement** : GS privé Les Baobabs (AE de Bamako Rive Droite, CAP de Torokorobougou), année 2026-2027 (rentrée 01/10/2026), T1, T2, T3.
- **Cycles et effectifs** : Crèche 2 groupes, 38 enfants · Maternelle 4 classes, 92 · Primaire 6 classes, 186 · Collège 4 classes, 105 · Lycée 2 classes, 65. Soit **486 élèves et 18 classes**.
- **Matières et coefficients** : Annexe B (2e année, 7e année, Terminale TSE), étendue aux autres niveaux.
- **Fonctions** : tableau du § 4.2. **Membres** : Mariam Keïta (Direction) et un membre par fonction, dont un membre à un seul cycle (espace verrouillé) et un membre multi-cycles (éducatrice et caissière, EF-FIN-11).
- **Cas de contrôle** : Aïcha Traoré, 2e année B, T1, avec un total des coefficients de 14, un total des points de 197,68 et une **moyenne de 14,12** (§ 8.2). C'est un test automatique.
- **Données en volume** (élèves, notes, présences, paiements) produites par un script **déterministe** `tools/generer-seed.ts` (PRNG à graine fixe, noms et prénoms maliens, téléphones +223). Le JSON produit est versionné. On régénère le seed avec `npm run seed`.

---

## 3. Structure du projet

```text
src/app
├── app.ts | app.html | app.scss | app.config.ts | app.routes.ts
├── architecture.spec.ts              # Test d'architecture (7 règles, § 4)
├── charte-couleurs.spec.ts           # Aucune couleur en dur hors des tokens
│
├── core/                             # Cadre applicatif
│   ├── auth/                         # Connexion web (écran 01), session, déconnexion après 2 h (EF-AUT-07)
│   ├── espace/                       # EspaceService : Vue globale | cycle ; mémorisation (EF-NAV-08 et 09)
│   ├── layouts/                      # Shell : sidebar 232 px, topbar 60 px, fil d'Ariane
│   ├── navigation/                   # Construction du menu à partir des descripteurs (EF-NAV-02 à 04, 07)
│   ├── recherche/                    # Recherche globale Ctrl K (EF-NAV-06)
│   ├── notifications/                # Cloche et compteur (centre de notifications)
│   ├── http/                         # Intercepteur d'erreurs → toasts et pages « accès refusé » explicites
│   └── demo/                         # Panneau de démo : horloge, boîte d'envoi, réinitialisation (mock seulement)
│
├── shared/                           # Boîte à outils UI et utilitaires, sans métier
│   ├── ui/                           # kb-button, kb-badge, kb-statut, kb-chip, kb-kpi, kb-progress,
│   │                                 # kb-data-table (EF-TAB-01 à 08), kb-pagination, kb-tabs,
│   │                                 # kb-stepper, kb-segmented, kb-switch, kb-dialog, kb-drawer,
│   │                                 # kb-empty-state, kb-avatar, kb-icon (SVG au trait)
│   ├── pipes/                        # montantFcfa, telephoneMali, dateFr, heure, pourcentage
│   ├── export/                       # csv, xlsx, impression A4
│   ├── utils/                        # tri, filtres, debounce, normaliser (accents)
│   └── styles/                       # _tokens.scss, _reset.scss, _print.scss
│
├── portail/                          # Première interface après connexion : /portail
│                                     # Choix de l'espace de travail (écran 36)
│
└── ms-scolarite/                     # Domaine Kalanblown (tout le back-office)
    ├── descripteur.ts                # Contrat exposé à core (menus par espace, recherche, compteurs)
    ├── routes.ts                     # SEUL fichier autorisé à importer features/*
    │
    │   # --- COUCHES TRANSVERSES (partagées par les features) ---
    ├── util-modeles/                 # Types du § 7, énumérations des statuts (§ 9), listes de valeurs (Annexe A),
    │                                 # cycles et couleurs des cycles
    ├── util-calculs/                 # § 8 : moyennes, moyenne générale, arrondi, rang ex æquo, mention,
    │                                 # appréciation, taux de présence, reste à payer, taux d'encaissement
    ├── util-acces/                   # Fonctions, domaines, niveaux (Aucun/Consulter/Gérer), peut(),
    │                                 # droitGuard, directive *kbSiDroit, permissions détaillées
    ├── menu/                         # Menu par espace : Vue globale et zone Pédagogie selon le cycle
    ├── data-access/
    │   ├── api/                      # ElevesApi, ClassesApi, AppelsApi, NotesApi, BulletinsApi, PaiementsApi…
    │   ├── stores/                   # Stores en signals par agrégat
    │   ├── mappers/                  # DTO ↔ modèle
    │   └── mock/                     # mockBackendInterceptor, MockDb, handlers/, horloge, boîte d'envoi
    ├── ui/                           # Composants visuels MÉTIER partagés entre features :
    │                                 # pastille de cycle, statut d'élève, carte élève, bulletin-apercu (A4),
    │                                 # echeancier-eleve, calendrier-presence-mensuel, selecteur-classe,
    │                                 # selecteur-periode, matrice-droits, fil-activite
    │
    │   # --- ÉCRANS ET DOMAINES MÉTIER (isolés entre eux) ---
    └── features/
        ├── tableaux-de-bord/         # 02 Vue globale ; 35, 37, 38, 39, 40 par cycle
        ├── a-traiter/                # 28 Centre « À traiter »
        ├── eleves/                   # 03 liste ; dossier à onglets 07, 08, 11 ou 12, 13, 14, 15, 16 ;
        │                             # 09 et 10 (préscolaire) ; sortie et transfert ; import Excel
        ├── admissions/               # 23 liste ou vue par étapes ; 24 inscription en 7 étapes ; réinscription
        ├── classes/                  # 25 tableau ; fiche classe ; salles ; affectations
        ├── presences/                # 04 appel ; justifications
        ├── emploi-du-temps/          # 27 grille ; conflits ; remplacements
        ├── evaluations/              # 26 saisie des notes ; création d'évaluation ; import
        ├── bulletins/                # 18 circuit ; 42 aperçu ; séance du conseil ; bulletin annuel
        ├── prescolaire/              # 17 journal crèche ; 21 vue éducatrice ; 22 carnet maternelle
        ├── lycee/                    # 19 conseils et orientation ; candidats DEF et Bac
        ├── incidents/                # 31
        ├── finances/                 # 05 paiements ; guichet ; échéances et impayés ; rapprochement ; caisse
        ├── communication/            # Messagerie et annonces (web)
        ├── calendrier/               # 41
        ├── rapports/                 # 29
        ├── equipe/                   # 32 liste ; 33 ajouter un membre ; 34 fiche ; fonctions ; journal d'audit
        └── parametres/               # 20 établissement ; 43 cycles et niveaux ; 44 matières ; 45 notation ;
                                      # frais et échéances ; listes de valeurs ; données de démo
```

Ce qui est partagé entre écrans va dans `ui/` ou `data-access/`, jamais dans une feature. C'est ce qui permet de respecter la règle 5 sans exception permanente :

| Besoin partagé | Utilisé par | Emplacement |
|---|---|---|
| Aperçu du bulletin (A4) | `bulletins`, `eleves` (onglet Scolarité) | `ui/bulletin-apercu` |
| Échéancier d'un élève | `finances`, `eleves` (onglet Finances) | `ui/echeancier-eleve` |
| Calendrier de présence mensuel | `presences`, `eleves` (onglet Présence) | `ui/calendrier-presence-mensuel` |
| Matrice domaine × cycle | `equipe` (fiche, ajout) | `ui/matrice-droits` |
| Agrégats des tableaux de bord | `tableaux-de-bord` | endpoint `/api/tableaux-de-bord/:espace`, calculé dans `data-access/mock` |

### 3.1 Le contrat `descripteur.ts`

`core` ne connaît **que** ce fichier. Il en tire le menu, les compteurs, la recherche et la liste des espaces :

```ts
export interface DescripteurMs {
  id: 'scolarite';
  espaces(ctx: ContexteUtilisateur): Espace[];             // Vue globale + cycles du périmètre (RG-ACC-04)
  menu(espace: Espace, droits: Droits): SectionMenu[];     // EF-NAV-02, 03, 04
  compteurs: () => Signal<Record<string, number>>;         // EF-NAV-07
  rechercher(q: string): Observable<ResultatRecherche[]>;  // EF-NAV-06
  routeEquivalente(url: string, cible: Espace): string;    // EF-NAV-08
}
```

### 3.2 Routage

```
/connexion                                     core/auth
/portail                                       portail (choix de l'espace)
/:espace/...                                   shell core/layouts, avec :espace = global | creche | maternelle | primaire | college | lycee
   └── loadChildren → ms-scolarite/routes.ts   (chaque feature chargée à la demande)
       ├── tableau-de-bord
       ├── a-traiter
       ├── eleves, eleves/:id/(vue-ensemble|presence|scolarite|finances|documents|communication|historique)
       ├── admissions, admissions/nouvelle, admissions/:id
       ├── classes, classes/:id
       ├── presences/appel/:classeId/:creneau
       ├── evaluations/saisie/:classeId/:matiereId
       ├── bulletins, bulletins/:classeId/:periode/apercu/:eleveId, bulletins/:classeId/:periode/conseil
       ├── journal (crèche), developpement, carnet, orientation (lycée)
       ├── finances/(paiements|guichet|impayes|rapprochement|caisse)
       ├── communication, calendrier, rapports
       ├── equipe, equipe/nouveau, equipe/:id, equipe/fonctions, equipe/audit
       └── parametres/(etablissement|cycles|matieres|notation|frais|listes|demo)
```

Chaque route porte `data: { droit: { domaine, niveau }, espaces: [...] }`. Un *guard* fonctionnel (`util-acces`) affiche une page « Vous n'avez pas accès aux finances de ce cycle » (RG-ACC-07) plutôt qu'une page vide.

---

## 4. Les 7 règles d'architecture (`architecture.spec.ts`)

Le test lit tous les fichiers `src/app/**/*.ts` (hors `*.spec.ts`), en extrait les `import` (API du compilateur TypeScript ou expression régulière robuste), résout les chemins (relatifs et alias `@core/*`, `@shared/*`, `@ms-scolarite/*`) puis vérifie :

| # | Règle | Message en cas d'échec |
|---|---|---|
| 1 | `shared/` n'importe ni `core/`, ni `portail/`, ni `ms-*/` | « shared doit rester sans métier » |
| 2 | `core/` et `portail/` n'importent d'un `ms-*` **que** `ms-*/descripteur.ts` (et `app.routes.ts` que `ms-*/routes.ts`) | « core ne connaît que le descripteur » |
| 3 | **Seul** `ms-scolarite/routes.ts` importe `ms-scolarite/features/*`. Aucune feature n'importe `routes.ts` | « seul routes.ts charge les features » |
| 4 | Aucune couche transverse (`util-*`, `menu`, `data-access`, `ui`) n'importe `features/` | « une couche transverse ne dépend pas d'un écran » |
| 5 | Un dossier `features/<A>` n'importe jamais `features/<B>` | « features isolées : déplacer le code commun dans ui/ ou data-access/ » |
| 6 | Sens des couches transverses : `util-modeles` ← `util-calculs` ← `util-acces` ← `data-access` ← `ui` ; `menu` n'importe que `util-*` | « couche importée dans le mauvais sens » |
| 7 | `data-access/mock/**` n'est importé que par `app.config.ts` (le *provider*) ; aucun fichier n'importe directement le seed JSON | « le mock doit pouvoir être retiré en une ligne » |

Pour la règle 5, on peut tenir une **liste d'exceptions temporaires** dans le test (avec date et ticket), sur le modèle de `features/bordereaux → features/publication` du gabarit. Elle est vide au départ.

`charte-couleurs.spec.ts` : aucune couleur hexadécimale ni `rgb()` en dur dans les `.scss` et les templates hors de `shared/styles/_tokens.scss`. Il vérifie aussi le contraste d'au moins 4,5:1 des paires texte et fond déclarées (ENF-08).

### 4.1 Tokens tirés des maquettes

```scss
--kb-primaire: #0F5E5A;  --kb-primaire-doux: #E3EFEE;  --kb-survol-ligne: #EEF5F4;
--kb-texte: #1C2321;     --kb-texte-2: #3D4643;        --kb-texte-3: #5C6461;
--kb-fond: #F6F5F1;      --kb-surface: #FFFFFF;        --kb-surface-2: #FAFAF7;
--kb-bord: #E4E2DA;      --kb-bord-fort: #CFCDC4;      --kb-separateur: #EFEDE6;
--kb-danger: #A13A2F;    --kb-danger-doux: #FDE9E6;
--kb-alerte: #8A5A12;    --kb-alerte-doux: #FBF1DE;    --kb-succes: #2F6B41;
// Cycles (texte / fond)
--kb-creche: #9B2C5A / #FCE8EF;     --kb-maternelle: #8A5A12 / #FBF1DE;
--kb-primaire-cycle: #2D5F8B / #E4EEF8;  --kb-college: #5E4387 / #F1ECF8;
--kb-lycee: #93452A / #F8E9E3;
// Formes
--kb-rayon: 8px; --kb-rayon-carte: 12px; --kb-h-bouton: 40px; --kb-h-ligne: 54px;
font-family: Inter, system-ui, sans-serif;
```

---

## 5. Passes de réalisation

Chaque passe se termine par une démo sur le seed, un `architecture.spec.ts` au vert et un commit par passe. Priorités du SFD : **M** d'abord ; **S** si le temps le permet ; **C** hors plan.

### Passe 0 · Socle
- `ng new` (standalone, SCSS, zoneless), ESLint, Prettier, Vitest, alias de chemins, Playwright.
- `architecture.spec.ts` (7 règles) et `charte-couleurs.spec.ts` **dès le départ**, sur une arborescence vide.
- `shared/styles` (tokens) et `shared/ui` : bouton, badge, statut, puce, KPI, barre de progression, onglets, boîte de dialogue, état vide.
- **`kb-data-table`** générique : recherche, filtres en pastilles avec compteurs, filtres déroulants, choix des colonnes, tri, lignes zébrées de 54 px, menu « … » accessible au clavier, pagination « x à y sur N » 10/25/50, sélection multiple et actions groupées, export, état vide, conservation de l'état dans l'URL (EF-TAB-01 à 08).
- *Pipes* de format (RG-ORG-07).
- **Fin de passe** : une page « catalogue » des composants (route `/dev/ui`), sans métier.

### Passe 1 · Faux backend, accès et navigation
- `util-modeles` (§ 7, § 9, Annexe A), `util-calculs` (§ 8, avec tests unitaires : formules A, B, C, ex æquo « 6e ex., 6e ex., 8e », arrondi au demi supérieur, cas Aïcha Traoré à 14,12).
- `data-access/mock` : `MockDb`, IndexedDB, intercepteur, latence, horloge simulée, boîte d'envoi, journal d'audit ; `tools/generer-seed.ts` et `kalanblown-db.json`.
- `util-acces` : fonctions du § 4.2, droits par domaine et par cycle, permissions détaillées du § 4.3, `peut()`, *guard*, directive.
- `core/auth` : connexion par email ou téléphone et mot de passe (comptes de démo affichés sur l'écran de connexion en mode mock), « rester connecté », déconnexion après 2 h.
- `portail` : choix de l'espace (écran 36). Espace verrouillé si l'utilisateur n'a qu'un cycle (RG-ACC-04).
- `core/layouts` et `navigation` : sidebar, sélecteur d'espace, menus par espace, topbar (fil d'Ariane, Ctrl K, année et période, aide, cloche, compte), compteurs du menu.
- `core/demo` : panneau de démo (changer d'utilisateur, horloge, boîte d'envoi, réinitialiser).
- **Fin de passe** : connexion en Directrice, puis en Enseignant ; menus différents ; accès refusé explicite.

### Passe 2 · Élèves, classes, admissions
- `eleves` : liste (EF-ELV-01), dossier à 7 onglets (EF-ELV-02 et 03), responsables et contact principal, personnes autorisées, santé visible selon les droits, documents avec alerte d'expiration, génération d'attestations (impression A4), historique, changement de classe, sortie de l'élève, import Excel avec rapport d'erreurs.
- `classes` : tableau (EF-CLA-01), statut selon le remplissage (RG-CLA-01), fiche classe *(à maquetter)*, création, affectations matière × classe × enseignant.
- `admissions` : liste et vue par étapes, circuit du § 5.3.1, **inscription en 7 étapes** avec brouillon automatique, détection des fratries par téléphone, pièces selon le niveau, âge minimal et dérogation, classe proposée, frais, puis à l'encaissement : élève créé, matricule, échéancier.
- **Fin de passe** : le parcours **CU-ADM-01** complet en test Playwright.

### Passe 3 · Présences, À traiter, tableaux de bord
- `presences` : appel par classe et par créneau, « Tout marquer présent », résumé en direct, brouillon, validation suivie de notifications dans la boîte d'envoi, modification d'un appel validé (permission et audit), justifications (accepter ou refuser).
- `a-traiter` : tâches automatiques (tableau du § 5.16) et manuelles, priorités, filtres, fermeture automatique.
- `tableaux-de-bord` : Vue globale (EF-TDB-01 à 03) et 5 tableaux de bord de cycle avec leurs indicateurs propres, mention « mis à jour à HH:MM ».
- **Fin de passe** : **CU-PRE-01**. On avance l'horloge de 30 min, une tâche « appel non fait » apparaît, puis disparaît une fois l'appel fait.

### Passe 4 · Pédagogie : paramètres, notes, bulletins
- `parametres` : cycles et niveaux (43), matières et coefficients (44), périodes et notation (45, formule A, B ou C, seuils), confirmation RG-PAR-01.
- `emploi-du-temps` : grilles par classe, par enseignant et par salle ; créneaux par cycle ; détection des conflits.
- `evaluations` : création, **grille de saisie au clavier** (Tab, virgule ou point, 0 à 20, vide = non saisi, « Absent à la composition »), calcul instantané avec `util-calculs`, statistiques, brouillon, validation, verrouillage, appréciation automatique.
- `bulletins` : bandeau des 5 étapes, tableau des classes, actions contextuelles et groupées, contrôles automatiques (EF-BUL-04), aperçu au format malien (§ 5.9.3) avec navigation d'un élève à l'autre et impression, **séance du conseil** *(à maquetter)*, publication avec notifications, bulletin annuel et décision.
- **Fin de passe** : **CU-BUL-01** de bout en bout, et le bulletin d'Aïcha Traoré affiche bien 14,12.

### Passe 5 · Préscolaire et lycée
- `prescolaire` : journal de la crèche (arrivée et départ avec contrôle des personnes autorisées, RG-CRE-01 ; repas, biberon, sieste, change, humeur…), vue groupe de l'éducatrice avec saisie rapide, alertes ; développement et carnet de maternelle par domaine (Acquis, En cours, À renforcer), comparaison avec la période précédente ; bulletin-carnet.
- `lycee` : séries, conseils et orientation (vœux et taux de réponse), candidats DEF et Bac *(à maquetter)*, élèves à suivre.
- `incidents` : déclaration, information de la famille, accusé de lecture, délai moyen.

### Passe 6 · Finances, communication, calendrier
- `parametres/frais` *(à maquetter)* : frais par niveau, échéances, remises (fratrie, personnel, bourse, exceptionnelle).
- `finances` : tableau des paiements, **guichet** *(à maquetter)* avec reçu numéroté, **Mobile Money simulé** (« En cours », puis « Validé » ou « Expiré » au bout de 15 min selon l'horloge), paiement partiel, annulation avec contre-reçu, **échéances et impayés** avec relances groupées, **rapprochement des virements** avec suggestion automatique, **caisse** (ouverture et clôture).
- `communication` *(à maquetter)* : messagerie rattachée à un élève, annonces ciblées et programmées, demande d'action (autorisation à signer), taux de lecture ; tout passe par la boîte d'envoi simulée.
- `calendrier` : vues mois, semaine et liste ; couleur par cycle ; événements générés automatiquement.

### Passe 7 · Équipe, audit, rapports
- `equipe` : liste (EF-EQU-01), **ajout d'un membre** (fonction qui pré-remplit les droits, cycles, droits par domaine, compteur d'ajustements, « Revenir aux droits de la fonction », invitation simulée), fiche membre (matrice), suspendre et réactiver, édition des fonctions *(à maquetter)*, **journal d'audit** *(à maquetter)*.
- `rapports` : effectifs, présence, résultats, finances ; export PDF et Excel.
- Paramètres restants : établissement (20, liste des CAP filtrée selon l'AE), listes de valeurs, modèles, canaux.
- **Fin de passe** : **CU-ACC-01**.

### Passe 8 (option) · Apps mobiles en PWA
Si l'on veut montrer les écrans mob-01 à 09 et dir-01 à 04 sans application native : un second domaine `ms-parents/` (et `ms-direction/`) avec ses propres `descripteur.ts`, `routes.ts` et `features/`, rendu mobile et service worker pour la consultation hors connexion (EF-PAR-M-10). Il réutilise le même faux backend. **Règle supplémentaire** : un `ms-*` n'importe jamais un autre `ms-*`. Les modèles communs passent alors dans `shared/` (types sans métier) ou sont dupliqués.

---

## 6. Écrans sans maquette à concevoir en cours de route

Ils sont marqués *(à maquetter)* ci-dessus : fiche classe ; frais et échéances ; échéances et impayés ; rapprochement ; caisse ; guichet ; messagerie et annonces ; séance du conseil ; bulletin annuel ; réinscription ; sortie et transfert ; import ; remplacements ; candidats DEF et Bac ; journal d'audit ; centre de notifications ; profil et sécurité ; édition des fonctions.

**Proposition** : on les construit directement avec les composants de `shared/ui` et `kb-data-table`, qui suivent déjà la charte. Chaque écran est validé sur la démo plutôt que maquetté d'abord.

## 7. Points du SFD qui influencent le frontend

| Point (§ 14) | Traitement dans le frontend mock |
|---|---|
| Formule de la moyenne, arrondi, ex æquo | Paramétrable dans `parametres/notation` ; formule A par défaut |
| Barème du primaire sur 20 ou sur 10 | Champ « note sur » par matière (EF-PAR-04) ; défaut 20 |
| Dates des T2 et T3 | Valeurs provisoires dans le seed, modifiables |
| Agrégateur Mobile Money | Simulé ; l'interface `PaiementMobileApi` isole le futur branchement |
| Bamanankan | Hors V1 web ; les textes sont centralisés pour une i18n future |

## 8. Hors de ce plan

Le backend réel, les vrais SMS, WhatsApp et Mobile Money, la double authentification et le code SMS (simulés par un code affiché dans le panneau de démo), l'application native et la console plateforme.
