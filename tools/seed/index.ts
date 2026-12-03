import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Db } from '../../src/app/ms-scolarite/util-modeles/db';
import { genererEleves, genererAdmissions } from './eleves';
import { genererFinances } from './finances';
import { genererAnnonces, genererAudit, genererCalendrier, genererMessages, genererNotifications, genererTachesManuelles } from './divers';
import { genererPedagogie } from './pedagogie';
import { genererPresences } from './presences';
import { genererDeveloppement, genererIncidents, genererJournalCreche, genererLycee } from './prescolaire';
import { Prng } from './prng';
import * as S from './structure';

export function genererDb(): Db {
  const rng = new Prng(20261124);
  const classes = S.classes();
  const matNiv = S.matieresNiveau();
  const parametres = S.parametres();
  const e = genererEleves(rng);
  const creneaux = S.creneaux(classes, matNiv, rng);
  const ped = genererPedagogie(rng, e.eleves, e.classeDe, e.aptitude, matNiv, parametres);
  const pres = genererPresences(rng, e.eleves, e.classeDe, creneaux);
  const fin = genererFinances(rng, S.frais(), e.eleves, e.classeDe, e.familles, e.responsables);
  const lycee = genererLycee(rng, e.eleves, e.classeDe);

  return {
    version: 1,
    maintenant: S.MAINTENANT,
    etablissement: S.ETABLISSEMENT,
    annees: [S.ANNEE],
    periodes: S.PERIODES,
    cyclesConfig: S.CYCLES_CONFIG,
    niveaux: S.NIVEAUX,
    salles: S.SALLES,
    classes,
    matieres: S.MATIERES,
    matieresNiveau: matNiv,
    fonctions: S.FONCTIONS,
    membres: S.membres(),
    affectations: S.affectations(classes, matNiv),
    responsables: e.responsables,
    eleves: e.eleves,
    inscriptions: e.inscriptions,
    documents: e.documents,
    admissions: genererAdmissions(rng, e.responsables),
    appels: pres.appels,
    presences: pres.presences,
    creneaux,
    evaluations: ped.evaluations,
    notes: ped.notes,
    saisies: ped.saisies,
    circuits: ped.circuits,
    bulletins: ped.bulletins,
    evenementsCreche: genererJournalCreche(rng, e.eleves, e.classeDe, pres.absentsParJour),
    developpement: genererDeveloppement(rng, e.eleves, e.classeDe, e.aptitude),
    voeux: lycee.voeux,
    candidats: lycee.candidats,
    incidents: genererIncidents(rng, e.eleves, e.classeDe),
    frais: S.frais(),
    echeancier: fin.echeancier,
    paiements: fin.paiements,
    sessionsCaisse: fin.sessionsCaisse,
    relances: fin.relances,
    messages: genererMessages(rng, e.eleves, e.classeDe, e.responsables),
    annonces: genererAnnonces(),
    evenements: genererCalendrier(),
    taches: genererTachesManuelles(),
    audit: genererAudit(),
    notifications: genererNotifications(),
    envois: [],
    parametres,
    compteurs: { matricules: e.eleves.length, demandes: 14, recus: fin.compteurs['recus'], mobileMoney: fin.compteurs['mobileMoney'], virements: fin.compteurs['virements'], eleves: e.eleves.length, responsables: e.responsables.length, membres: 30, incidents: 8, messages: 100, paiements: fin.paiements.length, relances: fin.relances.length, taches: 10, audit: 11, annonces: 4, evenements: 40 },
  };
}

const ici = dirname(new URL(import.meta.url).pathname);
const sortie = resolve(ici, '../../src/assets/mock/kalanblown-db.json');
const db = genererDb();
mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(sortie, JSON.stringify(db));
const taille = (JSON.stringify(db).length / 1024 / 1024).toFixed(2);
const compte = (k: keyof Db) => (Array.isArray(db[k]) ? (db[k] as unknown[]).length : 0);
console.log(`Seed écrit : ${sortie} (${taille} Mo)`);
for (const k of ['eleves', 'classes', 'responsables', 'membres', 'notes', 'appels', 'presences', 'echeancier', 'paiements', 'evenementsCreche', 'developpement', 'creneaux'] as (keyof Db)[]) console.log(`  ${k}: ${compte(k)}`);
