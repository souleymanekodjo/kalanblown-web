# Kalanblown — frontend Angular (sans backend)

Back-office web de la plateforme de gestion scolaire Kalanblown (SFD v1.0). Les données sont **simulées localement** :
un faux backend (`ms-scolarite/data-access/mock`) intercepte les appels HTTP `/api/*`, part d'un jeu de départ
(`src/assets/mock/kalanblown-db.json`) et conserve les modifications dans IndexedDB.

- Plan complet : [`../doc/PLAN_FRONTEND_ANGULAR_Kalanblown.md`](../doc/PLAN_FRONTEND_ANGULAR_Kalanblown.md)
- Journal d'avancement et décisions prises en autonomie : [`../doc/AVANCEMENT.md`](../doc/AVANCEMENT.md)

## Écrans réalisés

Élèves et familles (fiche à onglets), classes, admissions (assistant d'inscription), présences et appel, notes et bulletins,
emploi du temps, incidents, journal de crèche et carnet de développement, orientation et examens, finances (paiements, caisse,
échéances, rapprochement, grille des frais), communication, calendrier, équipe et accès (membres, fonctions et droits, audit),
rapports (académique, présence, finances, effectifs), paramètres (établissement, niveaux, matières, notation, règles de gestion).
Le détail des écarts avec les maquettes est dans le journal d'avancement.

## Commandes

```bash
npm install
npm start          # http://localhost:4200
npm test           # tests unitaires + architecture.spec.ts + charte-couleurs.spec.ts
npm run seed       # régénère src/assets/mock/kalanblown-db.json (déterministe)
npm run build
```

## Comptes de démonstration

Affichés sur l'écran de connexion (mode mock). Mot de passe commun : `kalanblown`.
