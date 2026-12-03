import { Routes } from '@angular/router';
import { espaceAutorise } from './data-access/guards/espace';

/** Routes du micro-service Scolarité : /:espace/… (espace = global ou un cycle). Seul fichier autorisé à charger les features. */
export const routes: Routes = [
  {
    path: 'global/profil',
    data: { titre: 'Mon profil' },
    loadComponent: () => import('./features/profil/profil').then((m) => m.Profil),
  },
  {
    path: ':espace',
    canActivate: [espaceAutorise],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tableau-de-bord' },
      // Pages de saisie et de détail (hors des cadres à onglets) : déclarées avant les routes génériques.
      { path: 'eleves/:id/modifier', data: { titre: 'Modifier la fiche' }, loadComponent: () => import('./features/eleve-fiche/modifier-fiche').then((m) => m.ModifierFiche) },
      { path: 'eleves/:id/certificat', data: { titre: 'Certificat de scolarité' }, loadComponent: () => import('./features/eleve-fiche/certificat').then((m) => m.Certificat) },
      { path: 'finances/encaisser', data: { titre: 'Enregistrer un paiement' }, loadComponent: () => import('./features/paiement/nouveau-paiement').then((m) => m.NouveauPaiement) },
      { path: 'finances/recus/:id', data: { titre: 'Reçu de paiement' }, loadComponent: () => import('./features/paiement/recu').then((m) => m.RecuPaiement) },
      { path: 'communication/annonces/nouvelle', data: { titre: 'Nouvelle annonce' }, loadComponent: () => import('./features/communication/nouvelle-annonce').then((m) => m.NouvelleAnnonce) },
      { path: 'calendrier/evenements/nouveau', data: { titre: 'Nouvel événement' }, loadComponent: () => import('./features/calendrier/formulaire-evenement').then((m) => m.FormulaireEvenement) },
      { path: 'calendrier/evenements/:id', data: { titre: 'Modifier un événement' }, loadComponent: () => import('./features/calendrier/formulaire-evenement').then((m) => m.FormulaireEvenement) },
      { path: 'equipe/membres/nouveau', data: { titre: 'Nouveau membre' }, loadComponent: () => import('./features/equipe/nouveau-membre').then((m) => m.NouveauMembre) },
      { path: 'equipe/membres/:id/droits', data: { titre: 'Droits du membre' }, loadComponent: () => import('./features/equipe/droits-membre').then((m) => m.DroitsMembre) },
      { path: 'incidents/declarer', data: { titre: 'Déclarer un incident' }, loadComponent: () => import('./features/incidents/declarer-incident').then((m) => m.DeclarerIncident) },
      { path: 'incidents/:id', data: { titre: 'Incident' }, loadComponent: () => import('./features/incidents/detail-incident').then((m) => m.DetailIncident) },
      {
        path: 'eleves',
        data: { titre: 'Élèves et familles' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/eleves/liste-eleves').then((m) => m.ListeEleves) },
          {
            path: ':id',
            loadComponent: () => import('./features/eleve-fiche/fiche-eleve').then((m) => m.FicheEleveCadre),
            children: [
              { path: '', pathMatch: 'full', loadComponent: () => import('./features/eleve-fiche/vue-ensemble').then((m) => m.VueEnsemble) },
              { path: 'documents', loadComponent: () => import('./features/eleve-fiche/documents').then((m) => m.OngletDocuments) },
              { path: 'historique', loadComponent: () => import('./features/eleve-fiche/historique').then((m) => m.OngletHistorique) },
              { path: 'presence', loadComponent: () => import('./features/eleve-fiche/presence').then((m) => m.OngletPresence) },
              { path: 'scolarite', loadComponent: () => import('./features/eleve-fiche/scolarite').then((m) => m.OngletScolarite) },
              { path: 'finances', loadComponent: () => import('./features/eleve-fiche/finances').then((m) => m.OngletFinances) },
              { path: 'communication', loadComponent: () => import('./features/eleve-fiche/communication').then((m) => m.OngletCommunication) },
            ],
          },
        ],
      },
      {
        path: 'admissions',
        data: { titre: 'Admissions' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/admissions/liste-admissions').then((m) => m.ListeAdmissions) },
          { path: 'nouvelle', data: { titre: 'Nouvelle demande' }, loadComponent: () => import('./features/admissions/nouvelle-demande').then((m) => m.NouvelleDemande) },
          { path: ':id', data: { titre: 'Dossier' }, loadComponent: () => import('./features/admissions/detail-admission').then((m) => m.DetailAdmission) },
        ],
      },
      {
        path: 'a-traiter',
        data: { titre: 'À traiter' },
        loadComponent: () => import('./features/taches/centre-taches').then((m) => m.CentreTaches),
      },
      {
        path: 'presences',
        data: { titre: 'Présences' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/presences/vue-jour').then((m) => m.PresencesJour) },
          { path: 'appel/:classeId', data: { titre: 'Appel' }, loadComponent: () => import('./features/presences/appel').then((m) => m.Appel) },
          { path: 'justifications', data: { titre: 'Justificatifs reçus', filtre: 'justifications' }, loadComponent: () => import('./features/presences/absences').then((m) => m.Absences) },
          { path: 'absences', data: { titre: 'Absences à justifier' }, loadComponent: () => import('./features/presences/absences').then((m) => m.Absences) },
        ],
      },
      {
        path: 'bulletins',
        data: { titre: 'Bulletins' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/bulletins/liste-bulletins').then((m) => m.ListeBulletins) },
          { path: ':classeId', data: { titre: 'Circuit de la classe' }, loadComponent: () => import('./features/bulletins/circuit-classe').then((m) => m.CircuitClasse) },
          { path: ':classeId/:eleveId', data: { titre: 'Bulletin' }, loadComponent: () => import('./features/bulletins/apercu-bulletin').then((m) => m.ApercuBulletin) },
        ],
      },
      {
        path: 'notes',
        data: { titre: 'Saisie des notes' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/notes/accueil-notes').then((m) => m.AccueilNotes) },
          { path: ':classeId/:matiereId', data: { titre: 'Grille de notes' }, loadComponent: () => import('./features/notes/saisie-notes').then((m) => m.SaisieNotes) },
        ],
      },
      {
        path: 'emploi-du-temps',
        data: { titre: 'Emploi du temps' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/emploi-du-temps/grille-edt').then((m) => m.GrilleEdt) },
          { path: 'remplacements', data: { titre: 'Remplacements' }, loadComponent: () => import('./features/emploi-du-temps/remplacements').then((m) => m.Remplacements) },
        ],
      },
      {
        path: 'journal',
        data: { titre: 'Journal de la journée' },
        loadComponent: () => import('./features/journal/journal-creche').then((m) => m.JournalCreche),
      },
      {
        path: 'developpement',
        data: { titre: 'Développement', cycle: 'creche' },
        loadComponent: () => import('./features/developpement/grille-developpement').then((m) => m.GrilleDeveloppement),
      },
      {
        path: 'carnet',
        data: { titre: 'Carnet de suivi', cycle: 'maternelle' },
        loadComponent: () => import('./features/developpement/grille-developpement').then((m) => m.GrilleDeveloppement),
      },
      {
        path: 'orientation',
        data: { titre: 'Orientation et examens' },
        loadComponent: () => import('./features/orientation/orientation-examens').then((m) => m.OrientationExamens),
      },
      {
        path: 'incidents',
        data: { titre: 'Incidents' },
        loadComponent: () => import('./features/incidents/liste-incidents').then((m) => m.ListeIncidents),
      },
      {
        path: 'finances',
        data: { titre: 'Finances' },
        loadComponent: () => import('./features/finances/cadre-finances').then((m) => m.CadreFinances),
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/finances/paiements').then((m) => m.FinancePaiements) },
          { path: 'echeances', data: { titre: 'Échéances et impayés' }, loadComponent: () => import('./features/finances/echeances').then((m) => m.FinanceEcheances) },
          { path: 'rapprochement', data: { titre: 'Rapprochement' }, loadComponent: () => import('./features/finances/rapprochement').then((m) => m.FinanceRapprochement) },
          { path: 'frais', data: { titre: 'Grille des frais' }, loadComponent: () => import('./features/finances/frais').then((m) => m.FinanceFrais) },
        ],
      },
      {
        path: 'communication',
        data: { titre: 'Communication' },
        loadComponent: () => import('./features/communication/cadre-communication').then((m) => m.CadreCommunication),
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/communication/messages').then((m) => m.CommunicationMessages) },
          { path: 'annonces', data: { titre: 'Annonces' }, loadComponent: () => import('./features/communication/annonces').then((m) => m.CommunicationAnnonces) },
          { path: 'modeles', data: { titre: 'Modèles de message' }, loadComponent: () => import('./features/communication/modeles').then((m) => m.CommunicationModeles) },
        ],
      },
      {
        path: 'rapports',
        data: { titre: 'Rapports' },
        loadComponent: () => import('./features/rapports/rapports').then((m) => m.Rapports),
      },
      {
        path: 'calendrier',
        data: { titre: 'Calendrier' },
        loadComponent: () => import('./features/calendrier/calendrier').then((m) => m.Calendrier),
      },
      {
        path: 'equipe',
        data: { titre: 'Équipe et accès' },
        children: [
          {
            path: '',
            loadComponent: () => import('./features/equipe/cadre-equipe').then((m) => m.CadreEquipe),
            children: [
              { path: '', pathMatch: 'full', loadComponent: () => import('./features/equipe/membres').then((m) => m.EquipeMembres) },
              { path: 'fonctions', data: { titre: 'Fonctions et droits' }, loadComponent: () => import('./features/equipe/fonctions').then((m) => m.EquipeFonctions) },
              { path: 'audit', data: { titre: "Journal d'audit" }, loadComponent: () => import('./features/equipe/audit').then((m) => m.EquipeAudit) },
            ],
          },
          { path: 'membres/:id', data: { titre: 'Fiche membre' }, loadComponent: () => import('./features/equipe/fiche-membre').then((m) => m.FicheMembre) },
        ],
      },
      {
        path: 'parametres',
        data: { titre: 'Paramètres' },
        loadComponent: () => import('./features/parametres/cadre-parametres').then((m) => m.CadreParametres),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'niveaux' },
          { path: 'etablissement', data: { titre: 'Établissement' }, loadComponent: () => import('./features/parametres/etablissement').then((m) => m.ParamEtablissement) },
          { path: 'niveaux', data: { titre: 'Cycles et niveaux' }, loadComponent: () => import('./features/parametres/niveaux').then((m) => m.ParamNiveaux) },
          { path: 'matieres', data: { titre: 'Matières et coefficients' }, loadComponent: () => import('./features/parametres/matieres').then((m) => m.ParamMatieres) },
          { path: 'notation', data: { titre: 'Périodes et notation' }, loadComponent: () => import('./features/parametres/notation').then((m) => m.ParamNotation) },
          { path: 'regles', data: { titre: 'Frais et règles de gestion' }, loadComponent: () => import('./features/parametres/regles').then((m) => m.ParamRegles) },
        ],
      },
      {
        path: 'classes',
        data: { titre: 'Classes' },
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/classes/liste-classes').then((m) => m.ListeClasses) },
          { path: ':id', loadComponent: () => import('./features/classes/detail-classe').then((m) => m.DetailClasse) },
        ],
      },
      {
        path: 'tableau-de-bord',
        data: { titre: 'Tableau de bord' },
        loadComponent: () => import('./features/tableau-de-bord/tableau-de-bord').then((m) => m.TableauDeBord),
      },
    ],
  },
];
