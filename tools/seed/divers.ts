import type { Annonce, EntreeAudit, Eleve, EvenementCalendrier, Message, NotificationWeb, Responsable, Tache } from '../../src/app/ms-scolarite/util-modeles/modeles';
import { DEF_CLASSES, PERIODES, TITULAIRES } from './structure';
import { Prng, pad } from './prng';

export function genererCalendrier(): EvenementCalendrier[] {
  const tous = ['creche', 'maternelle', 'primaire', 'college', 'lycee'] as const;
  const ev: EvenementCalendrier[] = [];
  let n = 0;
  const add = (titre: string, debut: string, type: EvenementCalendrier['type'], cycles: readonly string[] = tous, extra: Partial<EvenementCalendrier> = {}) =>
    ev.push({ id: `evt-${++n}`, titre, debut, journee: !debut.includes('T'), cycles: [...cycles] as EvenementCalendrier['cycles'], classeIds: [], visibleFamilles: true, type, auto: true, rappel: 'aucun', ...extra });
  for (const p of PERIODES) {
    add(`Début du ${p.libelle}`, p.debut, 'periode');
    add(`Clôture de la saisie des notes · ${p.libelle}`, p.clotureNotes, 'cloture', ['primaire', 'college', 'lycee'], { visibleFamilles: false });
    add(`Conseils de classe · ${p.libelle}`, p.conseil, 'conseil', ['primaire', 'college', 'lycee'], { visibleFamilles: false });
    add(`Remise des bulletins · ${p.libelle}`, p.remiseBulletins, 'bulletins', ['primaire', 'college', 'lycee']);
  }
  for (const [titre, date] of [['Échéance scolarité · 1er trimestre', '2026-10-15'], ['Échéance scolarité · 2e trimestre', '2027-01-15'], ['Échéance scolarité · 3e trimestre', '2027-04-15']] as const) add(titre, date, 'echeance');
  for (const [m, date] of [['novembre', '2026-11-05'], ['décembre', '2026-12-05'], ['janvier', '2027-01-05'], ['février', '2027-02-05'], ['mars', '2027-03-05']] as const) add(`Échéance mensuelle · ${m}`, date, 'echeance', ['creche', 'maternelle']);
  add('Échéance cantine de décembre', '2026-12-15', 'echeance', ['creche', 'maternelle', 'primaire']);
  add('Vacances de fin d\'année', '2026-12-19', 'vacances', tous, { fin: '2027-01-03T23:59' });
  for (const [titre, date] of [['Noël (à valider)', '2026-12-25'], ['Jour de l\'An (à valider)', '2027-01-01'], ['Fête de l\'Armée (à valider)', '2027-01-20'], ['Korité (à valider)', '2027-03-10'], ['Journée des martyrs (à valider)', '2027-03-26'], ['Fête du Travail (à valider)', '2027-05-01'], ['Tabaski (à valider)', '2027-05-16']] as const) add(titre, date, 'vacances');
  add('Réunion des parents · Primaire', '2026-11-28T09:00', 'reunion', ['primaire'], { auto: false, rappel: 'j-2' });
  add('Sortie pédagogique · Maternelle (zoo de Bamako)', '2026-12-03T08:30', 'sortie', ['maternelle'], { auto: false });
  add('Fête de Noël de la crèche', '2026-12-17T10:00', 'autre', ['creche', 'maternelle'], { auto: false });
  add('Examen blanc du DEF', '2027-01-12', 'examen', ['college'], { auto: false });
  add('Examen blanc du Baccalauréat', '2027-01-19', 'examen', ['lycee'], { auto: false });
  add('Portes ouvertes', '2027-02-20T09:00', 'autre', tous, { auto: false });
  return ev;
}

export function genererMessages(rng: Prng, eleves: Eleve[], classeDe: Map<string, string>, responsables: Responsable[]): Message[] {
  const msgs: Message[] = [];
  const choisis = rng.melanger(eleves).slice(0, 28);
  const SUJETS_ECOLE = ['Bonjour, nous vous informons que la réunion des parents aura lieu le 28/11 à 09:00.', 'Merci de nous transmettre le carnet de vaccination mis à jour.', 'Votre enfant a bien progressé ce trimestre, félicitations.', 'Rappel : la prochaine échéance de scolarité est fixée au 05/12.'];
  const SUJETS_FAMILLE = ['Bonjour, mon enfant sera absent demain pour un rendez-vous médical.', 'Merci pour l\'information, nous passerons au secrétariat.', 'Pouvez-vous m\'indiquer les horaires de la cantine ?', 'Bien reçu, merci beaucoup.'];
  choisis.forEach((e, i) => {
    const tit = TITULAIRES[classeDe.get(e.id)!];
    const base = `2026-11-${pad(rng.entier(16, 23))}T${pad(rng.entier(8, 17))}:${pad(rng.entier(0, 59))}`;
    msgs.push({ id: `msg-${i}-1`, eleveId: e.id, dateHeure: base, sens: 'ecole', auteurId: tit, contenu: rng.choisir(SUJETS_ECOLE), lu: i % 3 !== 0, canal: 'app' });
    if (i % 3 !== 0) msgs.push({ id: `msg-${i}-2`, eleveId: e.id, dateHeure: base.replace(/T\d\d/, (m) => `T${pad(Math.min(23, Number(m.slice(1)) + 1))}`), sens: 'famille', auteurId: e.responsables[0].responsableId, contenu: rng.choisir(SUJETS_FAMILLE), lu: true, canal: 'app' });
  });
  // Une demande d'autorisation de sortie à signer.
  const e = eleves.find((x) => classeDe.get(x.id) === 'cls-ma-gs-a')!;
  msgs.push({
    id: 'msg-autorisation',
    eleveId: e.id,
    dateHeure: '2026-11-23T14:00',
    sens: 'ecole',
    auteurId: TITULAIRES['cls-ma-gs-a'],
    contenu: 'Sortie pédagogique au zoo de Bamako le 03/12. Merci de signer l\'autorisation.',
    lu: false,
    canal: 'app',
    action: { type: 'autorisation', libelle: 'Autorisation de sortie · zoo de Bamako', echeance: '2026-12-01', reponses: [] },
  });
  void responsables;
  return msgs;
}

export function genererAnnonces(): Annonce[] {
  return [
    { id: 'ann-1', titre: 'Réunion des parents · Primaire', contenu: 'Chers parents, la réunion trimestrielle aura lieu le samedi 28/11 à 09:00 dans la cour de l\'école.', cible: { type: 'cycle', ids: ['primaire'] }, auteurId: 'mb-keita', creeLe: '2026-11-23T11:00', envoyeeLe: '2026-11-23T11:30', statut: 'envoyee', destinataires: 186, lus: 131 },
    { id: 'ann-2', titre: 'Sortie pédagogique · Maternelle', contenu: 'Une sortie au zoo de Bamako est prévue le 03/12. Merci de retourner l\'autorisation signée avant le 01/12.', cible: { type: 'cycle', ids: ['maternelle'] }, auteurId: 'mb-coulibaly', creeLe: '2026-11-23T14:00', envoyeeLe: '2026-11-23T14:00', statut: 'envoyee', destinataires: 92, lus: 58, action: { type: 'autorisation', libelle: 'Autorisation de sortie · zoo de Bamako', echeance: '2026-12-01', reponses: [] } },
    { id: 'ann-3', titre: 'Rappel : échéance du 2e trimestre', contenu: 'Nous rappelons que le 2e trimestre est à régler avant le 15/01.', cible: { type: 'etablissement', ids: [] }, auteurId: 'mb-keita', creeLe: '2026-11-24T07:30', programmeeLe: '2027-01-05T08:00', statut: 'programmee', destinataires: 486, lus: 0 },
    { id: 'ann-4', titre: 'Remise des bulletins du 1er trimestre', contenu: 'Les bulletins seront remis aux familles le vendredi 18/12.', cible: { type: 'etablissement', ids: [] }, auteurId: 'mb-keita', creeLe: '2026-11-20T10:00', statut: 'brouillon', destinataires: 486, lus: 0 },
  ];
}

export function genererAudit(): EntreeAudit[] {
  const e: Omit<EntreeAudit, 'id'>[] = [
    { dateHeure: '2026-11-24T07:52', membreId: 'mb-keita', action: 'Connexion', objet: 'Compte Mariam Keïta' },
    { dateHeure: '2026-11-24T07:50', membreId: 'mb-keita', action: 'Validation des bulletins', objet: '10e année A · 1er trimestre' },
    { dateHeure: '2026-11-23T17:40', membreId: 'mb-keita', action: 'Validation des bulletins', objet: 'Terminale TSE · 1er trimestre' },
    { dateHeure: '2026-11-23T12:10', membreId: 'mb-sidibe', action: 'Export de données', objet: 'Liste des élèves · 486 lignes' },
    { dateHeure: '2026-11-22T10:00', membreId: 'mb-keita', action: 'Invitation envoyée', objet: 'Fanta Haïdara', nouveau: 'Enseignant · Primaire' },
    { dateHeure: '2026-11-19T09:25', membreId: 'mb-keita', action: 'Suspension', objet: 'Issa Togola', ancien: 'Actif', nouveau: 'Suspendu' },
    { dateHeure: '2026-11-17T10:05', membreId: 'mb-diarra', action: 'Annulation de paiement', objet: 'Contre-reçu ANN-REC', nouveau: 'Erreur de saisie du montant' },
    { dateHeure: '2026-11-16T15:30', membreId: 'mb-keita', action: 'Modification de droits', objet: 'Rokia Diakité', ancien: 'Finances : aucun', nouveau: 'Finances : gérer (Crèche, Maternelle)' },
    { dateHeure: '2026-11-12T11:00', membreId: 'mb-camara', action: 'Modification d\'une note verrouillée', objet: '9e année A · Mathématiques', ancien: '8', nouveau: '9' },
    { dateHeure: '2026-11-05T09:00', membreId: 'mb-sidibe', action: 'Archivage d\'un élève', objet: 'Dossier transféré' },
    { dateHeure: '2026-10-02T08:30', membreId: 'mb-keita', action: 'Modification de droits', objet: 'Rokia Diakité', nouveau: 'Caisse partagée' },
  ];
  return e.map((x, i) => ({ id: `aud-${pad(i + 1, 3)}`, ...x }));
}

export function genererNotifications(): NotificationWeb[] {
  return [
    { id: 'nt-1', membreId: 'mb-keita', dateHeure: '2026-11-24T08:35', titre: 'Appel non fait', detail: '2e année B · enseignante absente', lien: '/primaire/presences/appel/cls-p2b', lu: false },
    { id: 'nt-2', membreId: 'mb-keita', dateHeure: '2026-11-24T08:10', titre: 'Incident déclaré', detail: 'Petite section A · famille à prévenir', lien: '/global/incidents', lu: false },
    { id: 'nt-3', membreId: 'mb-keita', dateHeure: '2026-11-23T18:20', titre: 'Justificatifs reçus', detail: '3 nouveaux justificatifs à traiter', lien: '/global/a-traiter', lu: true },
  ];
}

export function genererTachesManuelles(): Tache[] {
  return [
    { id: 'tch-m1', type: 'manuelle', titre: 'Préparer la réunion des parents du 28/11', detail: 'Salle, ordre du jour, convocations', priorite: 'normale', domaine: 'communication', responsableId: 'mb-keita', echeance: '2026-11-27T17:00', lien: '/global/calendrier', statut: 'ouverte', auto: false, creeLe: '2026-11-22T09:00' },
    { id: 'tch-m2', type: 'manuelle', titre: 'Commander les fournitures du 2e trimestre', detail: 'Craies, cahiers, photocopies', priorite: 'normale', domaine: 'parametres', responsableId: 'mb-sidibe', echeance: '2026-12-05T17:00', lien: '/global/a-traiter', statut: 'ouverte', auto: false, creeLe: '2026-11-20T10:00' },
  ];
}

export { DEF_CLASSES };
