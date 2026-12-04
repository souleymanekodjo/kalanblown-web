# Journal d'avancement — frontend Kalanblown

Travail réalisé en autonomie, un commit + push par passe ou fonctionnalité. Les décisions prises sans validation sont notées ici.

## Décisions prises en autonomie

- **Emplacement** : projet Angular 22 à la racine du dépôt (au départ dans `kalanblown-web/` de l’ancien dépôt `sms-web-app`, qui contient l’ancienne application PHP).
- **Domaine métier** : un seul micro-service front `ms-scolarite/` (voir plan § 3).
- **Alias** : `@core/*`, `@shared/*`, `@portail/*`, `@scolarite/*`.
- **Excel** : export SpreadsheetML (.xls) sans dépendance, plutôt que SheetJS.
- **Faux backend** : les services appellent de vraies URL `/api/...` ; un intercepteur HTTP terminal (`data-access/mock/`) joue le serveur (droits 403 explicites, 409, 422, latence 150-400 ms, numérotation, audit, messages SMS/WhatsApp simulés dans une boîte d'envoi). Base chargée par `fetch` depuis `assets/mock/kalanblown-db.json`, persistée dans IndexedDB, exportable/importable/réinitialisable depuis le panneau « Démonstration » (icône i de la barre du haut). Pour brancher un vrai serveur : retirer 2 lignes dans `app.config.ts`.
- **Contrat core ↔ micro-service** : `shared/ms/descripteur.ts` (interface `DescripteurMs`) ; `ms-scolarite/descripteur.ts` l'implémente (menu, espaces, compteurs, notifications, recherche Ctrl K, panneau démo). Le shell ne connaît rien d'autre du métier.
- **Session** : jeton = identifiant du membre (simulation), conservé dans `localStorage`, déconnexion après 2 h d'inactivité. Comptes de démonstration listés sur l'écran de connexion, mot de passe `kalanblown`.
- **Tâches « À traiter »** : calculées par le serveur simulé (`mock/taches.ts`) à chaque écriture et fermées automatiquement quand leur motif disparaît.
- **Dates** : chaînes ISO locales (`AAAA-MM-JJ`, `AAAA-MM-JJTHH:MM`), horloge simulée (`Horloge`) pour les règles temporelles.

## Passes

| Passe | Contenu | État |
|---|---|---|
| 0 | Socle : tokens, styles, kb-data-table, pipes, architecture.spec, charte-couleurs.spec | fait |
| 1 | Données de démonstration (486 élèves), calculs SFD § 8, modèle de droits § 4, faux backend, auth, shell (barre latérale, fil d'Ariane, Ctrl K, notifications, sélecteur d'espace), menu par droits, portail de connexion | fait |
| 2 | Élèves et familles (liste, fiche à onglets, documents, historique), classes (liste, détail), admissions (liste par étapes, assistant d'inscription en 7 étapes avec brouillon automatique, dossier avec pièces, transitions, inscription définitive → fiche élève + échéancier + SMS simulé) | fait |

### Écarts connus avec la maquette (passe 2)

- Effectifs et noms de classes du jeu de démonstration légèrement différents (rang « sur 31 » au lieu de « sur 26 », badge « À traiter » à 16 au lieu de 6, compteurs d'admissions).
- L'inscription entre dans les classes de l'année scolaire en cours ; l'âge minimal est contrôlé au 31/12 de cette année (RG-ADM-01), dérogation réservée à la direction.
- Les échéances déjà passées à la date d'inscription sont reportées à cette date (pas de retard artificiel pour un nouvel élève).
- Onglets de la fiche élève Présence, Scolarité, Finances, Communication : emplacements affichés « à venir », réalisés dans les passes 3, 4 et 6.
| 3 | Présences (vue du jour, appel avec validation et SMS aux familles, absences à justifier, justificatifs), onglet Présence de la fiche élève, centre « À traiter », tableaux de bord global et par cycle | fait |

### Écarts connus avec la maquette (passe 3)

- « À traiter » : 16 tâches ouvertes dans la vue globale (les justificatifs et absences sans justificatif sont séparés par cycle pour respecter les droits) contre 8 sur la maquette.
- Le secrétariat ne fait que consulter les présences (SFD § 4.2) : la justification d'une absence est réservée à la direction, aux directeurs de cycle, enseignants et surveillants.
- Taux de présence d'un élève de démonstration (Aïcha Traoré) : 87 % (données aléatoires de la base) contre 95 % sur la maquette.
- Dashboards des cycles : un seul gabarit adaptable (classes, bulletins, actions rapides) ; les blocs spécifiques à la crèche (journal) et à la maternelle (carnet) viendront avec la passe 5.
- « Encaissé en novembre » : pourcentage = encaissé ÷ (encaissé + reste dû échu).
| 4a | Saisie des notes (grille par classe et matière, validation, verrouillage), circuit des bulletins en 5 étapes, exceptions de composition, aperçu A4 imprimable, onglet Scolarité de la fiche élève | fait |

### Écarts connus avec la maquette (passe 4a)

- Rang « sur 31 » (effectif du jeu de démonstration) au lieu de « sur 26 ».
- Une exception de composition (SFD § 8.1) est accordée par la direction ou le directeur de cycle, avec motif obligatoire ; elle est tracée dans le journal.
- Les notes sont verrouillées à l'étape « Validé » ; seule la direction peut encore les corriger.
- L'impression passe par le navigateur (Imprimer / PDF) sur la zone du bulletin, sans génération de PDF côté serveur.
| 4b | Emploi du temps (vues classe / enseignant / salle, glisser-déposer avec détection des conflits, ajout et suppression de cours, impression, remplacements d'enseignants absents) ; paramètres (établissement, cycles et niveaux, matières et coefficients, périodes et notation) | fait |

### Écarts connus avec la maquette (passe 4b)

- Le jeu de démonstration ne contient aucun conflit d'emploi du temps (la maquette en montre un volontairement) : un conflit apparaît dès qu'un cours est déplacé sur une salle ou un enseignant occupé.
- Le terrain de sport est une salle partagée : plusieurs classes peuvent l'occuper en même temps sans conflit.
- Les rubriques « Frais de scolarité » et « Équipe et accès » des paramètres arrivent avec les passes 6 et 7.
- Un niveau qui compte des élèves ne peut pas être désactivé ; une matière avec notes ne peut plus être retirée d'un niveau.
- Les modifications de coefficients et de formule s'appliquent aux prochains calculs (les moyennes sont recalculées à la demande, pas figées).
| 5a | Incidents : registre, déclaration avec recherche d'élève, information de la famille (message simulé), lecture, signature demandée, suivi disciplinaire, clôture | fait |

### Écarts connus avec la maquette (passe 5a)

- Le bouton « Marquer comme lu (démo) » simule l'accusé de lecture de la famille, qui viendrait normalement du portail parent.
- L'exclusion temporaire est réservée à la fonction Direction (règle posée en autonomie, non précisée par le SFD).
| 5b | Journal quotidien de la crèche (arrivée, repas, humeur, sieste, change, santé, départ avec personne autorisée, activités, alertes, message aux familles), carnet de développement crèche et maternelle par domaine sans note, onglet Développement de la fiche élève, orientation et examens (candidats DEF et Bac, vœux, avis du conseil) | fait |

### Écarts connus avec la maquette (passe 5b)

- Les enfants d'un groupe sont tous attendus au départ : ceux sans arrivée enregistrée sont « attendus » (l'horloge simulée est à 08:40).
- Les valeurs du repas suivent le jeu de démonstration (tout, ¾, ½, bouchées, refusé) ; l'humeur « Très bien » correspond à « Joyeux » dans les données.
- Une éducatrice ne voit que son groupe (titulaire ou affectation), les autres groupes répondent 403.
- « Générer les carnets PDF » et « Envoyer une photo aux familles » ne sont pas reproduits (pas de fichiers) ; un message texte aux familles est disponible à la place.
- Un résultat d'examen ne peut être saisi que si le dossier est complet et l'identité vérifiée (règle posée en autonomie).
| 6a | Finances : tableau de bord du jour et du mois, paiements (espèces, Orange/Moov Money avec confirmation simulée et expiration, virements), caisse (ouverture, clôture avec écart commenté), échéances et impayés avec relance SMS, rapprochement des virements avec suggestions, grille des frais, annulation avec contre-reçu, remises motivées, reçu imprimable, onglet Finances de la fiche élève | fait |

### Écarts connus avec la maquette (passe 6a)

- Totaux annuels d'Aïcha Traoré : 367 500 F (frais du jeu de démonstration) au lieu de 455 000 F ; les montants d'encaissement du mois diffèrent aussi.
- Mobile Money : le payeur ne reçoit pas de vrai message USSD ; une fenêtre permet de simuler la réponse de l'opérateur (validé ou refusé). Sans réponse, la demande expire au bout de 15 minutes simulées.
- Les espèces ne s'encaissent que si la caisse du jour est ouverte ; la clôture est réservée à la comptabilité et à la direction (écart non nul : commentaire obligatoire).
- Un paiement partiel est réparti dans l'ordre des échéances ; un montant supérieur au reste dû est refusé.
- Le changement d'un montant dans la grille des frais n'affecte pas les échéanciers déjà générés.
- Les relances automatiques (J-3, J+7, J+15) ne sont pas planifiées : « Relancer les impayés » envoie les SMS à la demande, une fois par semaine au plus par famille.
- Le reçu est imprimé via le navigateur (Imprimer / PDF) ; pas de génération de PDF serveur.
| 6b | Communication : conversations avec les familles (liste, fil, modèles de message, pièce jointe nommée, envoi par application/WhatsApp/SMS simulé, lecture), annonces (établissement, cycle, niveau, classe ; envoi, programmation, brouillon, réponse demandée, suivi des lectures), onglet Communication de la fiche élève | fait |

### Écarts connus avec la maquette (passe 6b)

- Les réponses des familles viendraient du portail parent : le bouton « Simuler une réponse » (démo) en crée une dans le fil.
- Une annonce à un cycle, à un niveau ou à l'établissement exige la permission « annonce à un cycle » (directeur de cycle, direction) ou des droits sur tous les cycles (secrétariat) ; un enseignant n'écrit qu'à ses classes. Règle posée en autonomie.
- Une annonce programmée ne part pas toute seule (pas d'horloge d'arrière-plan) : « Envoyer maintenant » la déclenche ; l'envoi d'une annonce ne génère pas un message simulé par famille pour ne pas saturer la boîte d'envoi de démonstration.
- Les pièces jointes sont représentées par un nom de fichier (pas d'envoi réel) ; l'onglet « Archivés » de la maquette n'est pas reproduit.
- Les destinataires d'une annonce sont comptés en élèves concernés (un message par élève).
| 6c | Calendrier : vues mois, semaine et liste, filtre par cycle, « À venir », ajout, modification et suppression d'événements (cycles, visibilité famille, rappel), rappel aux familles (annonce générée) | fait |

### Écarts connus avec la maquette (passe 6c)

- Les événements générés par les périodes de l'année (début de trimestre, clôture des notes, conseils, remise des bulletins) sont en lecture seule : ils se modifient dans Paramètres › Périodes et notation.
- Un événement se crée pour des cycles entiers (pas de ciblage par classe dans le formulaire, même si le modèle le permet).
- Le rappel automatique (J-1, J-2, J-7) est enregistré avec l'événement mais ne part pas seul : le bouton « Envoyer un rappel aux familles » crée l'annonce correspondante dans la communication.
- Les droits de création suivent ceux des annonces : directeur de cycle (son cycle), secrétariat et direction (tous les cycles).
- Une journée de vacances répète le titre sur chaque jour du bandeau (pas de bandeau continu sur plusieurs jours).
| 7a | Équipe et accès : liste des membres (filtres, ajout avec invitation SMS), fonctions et droits par domaine, permissions détaillées, fiche membre (profil, droits effectifs, ajustements, classes, activité, suspension, réactivation, renvoi d'invitation), journal d'audit | fait |

### Écarts connus avec la maquette (passe 7a)

- L'invitation envoie un SMS simulé (boîte d'envoi de démonstration) ; le code d'activation affiché (482 913) est fictif et il n'y a pas de réinitialisation de mot de passe.
- Seule la fonction Direction (permission `equipe.fonctions`) modifie les fonctions et les domaines sensibles (équipe, paramètres) d'un membre.
- La fonction Direction est immuable ; le dernier compte Direction ne peut être ni suspendu ni rétrogradé ; on ne modifie pas son propre accès.
- Un ajustement identique au droit par défaut de la fonction est supprimé automatiquement ; les ajustements s'appliquent à l'ensemble des cycles du membre (pas de granularité par cycle).
- Une fonction qui compte des membres ne peut pas être supprimée ; les fonctions système (les neuf de départ) non plus.
- Un membre suspendu perd sa session immédiatement (réponse 401).
| 7b | Rapports : onglets Académique (taux de réussite, moyenne de l'établissement, élèves en difficulté, moyenne par classe, élèves à suivre), Présence, Finances (recouvrement par cycle, modes de paiement), Effectifs ; choix de la période, export Excel et PDF | fait |

### Écarts connus avec la maquette (passe 7b)

- Les moyennes portent sur tous les élèves notés de la période (pas seulement les notes publiées) ; le jeu de démonstration donne 78,1 % de réussite et 11,5 de moyenne au lieu de 78 % et 12,6.
- La maternelle affiche la part de domaines « acquis » du carnet de développement ; la crèche n'a ni moyenne ni pourcentage.
- Chaque rapport est limité aux cycles que le profil peut consulter (le directeur de cycle ne voit que son cycle) ; l'export est réservé au niveau « Exporter » du domaine Rapports.
- L'export Excel produit un fichier .xls (SpreadsheetML) par onglet, avec la liste complète des élèves à suivre en plus ; l'export PDF passe par l'impression du navigateur sur la zone du rapport.
- Les rapports de présence et de finances sont ajoutés par rapport à la maquette, qui ne détaille que l'onglet Académique ; leurs indicateurs suivent les règles du SFD (§ 8.6 et § 8.7).
| 7c | Paramètres : rubrique « Frais et règles de gestion » (impayé, remise fratrie, paiement partiel, expiration Mobile Money, jours de relance, présences, admissions, classes, documents, communication, session) avec validation et journal ; lien vers Équipe et accès | fait |

### Écarts connus avec la maquette (passe 7c)

- Les montants des frais restent dans la grille des frais (Finances) ; la rubrique de paramètres regroupe les règles et renvoie vers cette grille.
- Seule la direction modifie les règles ; les profils qui consultent les paramètres les voient en lecture seule.
- Les valeurs sont lues par les calculs à chaque requête, sauf la déconnexion après inactivité, qui reste fixée côté démonstration ; les relances automatiques suivent désormais les jours paramétrés (voir « Finitions »).

## Finitions (parties inachevées)

- Tâches de fond du serveur simulé (`data-access/mock/planificateur.ts`), rejouées après chaque modification et à chaque avance de l'horloge : envoi des annonces programmées, rappels du calendrier au jour prévu, relances de paiement aux décalages paramétrés (jamais rétroactives avant la date de départ).
- Calendrier : un événement peut viser certaines classes ; les événements sur plusieurs jours forment un bandeau continu.
- Messagerie : onglet « Archivés » ; un nouvel échange ressort la conversation des archives.
- Tableaux de bord : journée de la crèche et avancement des carnets (crèche et maternelle) à la place des indicateurs de notes.
- Carnets : impression d'une page par enfant (PDF via le navigateur).
- Corrections : barre de défilement parasite sous les onglets ; composant « onglet à venir » inutilisé supprimé.

### Restent ouverts

- Envoi d'une photo aux familles et pièces jointes réelles (seul le nom du fichier est enregistré).
- Réinitialisation du mot de passe, déconnexion après inactivité réglable.
- Ajustements de droits par cycle ; jeu de démonstration sans conflit d'emploi du temps.

## Bilan

Les passes 0 à 7 couvrent l'ensemble du menu de la maquette. 185 tests (calculs, droits, faux backend, architecture, charte de couleurs) passent ;
un balayage de toutes les routes dans les six espaces (vue globale et cinq cycles) ne produit aucune erreur de console.
Pistes restantes : portail parent (hors périmètre du back-office), génération de PDF côté serveur, branchement d'un vrai backend (retirer l'intercepteur dans `app.config.ts`).
