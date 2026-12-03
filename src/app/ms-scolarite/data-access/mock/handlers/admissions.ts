import { AdmissionDetailDto, AdmissionListeDto } from '../../../util-modeles/dto';
import { TRANSITIONS_ADMISSION, STATUTS_ADMISSION, TYPES_DOCUMENT } from '../../../util-modeles/libelles';
import { DemandeAdmission, StatutAdmission } from '../../../util-modeles/modeles';
import { Contexte, Route, dateDe } from '../contexte';
import { conflit, introuvable, invalide } from '../erreurs';
import { fraisPrevisionnels, fratrieDeDemande, inscrireDepuisDemande, normaliserTel } from '../service-inscription';
import { Db } from '../../../util-modeles/db';

const TEL = /^\+223 ?\d{2} ?\d{2} ?\d{2} ?\d{2}$/;

function demande(ctx: Contexte, id: string, niveau: 'consulter' | 'gerer' = 'consulter'): DemandeAdmission {
  const d = ctx.db.admissions.find((x) => x.id === id);
  if (!d) throw introuvable('Demande introuvable');
  const n = ctx.db.niveaux.find((x) => x.id === d.niveauId)!;
  ctx.exigerSurCycle('admissions', niveau, n.cycle);
  return d;
}

/** Âge au 31 décembre de l'année de rentrée (RG-ADM-01). */
export function ageAu31Decembre(naissance: string, anneeRentree: number): number {
  const [a, m, j] = naissance.split('-').map(Number);
  void m;
  void j;
  return anneeRentree - a;
}

function anneeRentree(db: Db): number {
  // Année de la rentrée des classes dans lesquelles l'élève sera inscrit (année scolaire active).
  const a = db.annees.find((x) => x.active) ?? db.annees[0];
  return Number(a.debut.slice(0, 4));
}

function liste(ctx: Contexte, d: DemandeAdmission): AdmissionListeDto {
  const n = ctx.db.niveaux.find((x) => x.id === d.niveauId)!;
  const p = d.responsables.find((r) => r.principal) ?? d.responsables[0];
  return {
    id: d.id,
    numero: d.numero,
    candidat: `${d.enfant.prenom} ${d.enfant.nom}`,
    sexe: d.enfant.sexe,
    niveauId: d.niveauId,
    niveauNom: n.libelle,
    cycle: n.cycle,
    parentNom: p ? `${p.prenom} ${p.nom}` : '',
    parentTel: p?.telephone ?? '',
    creeLe: d.creeLe,
    piecesRecues: d.pieces.filter((x) => x.recue).length,
    piecesTotal: d.pieces.length,
    statut: d.statut,
    brouillon: d.etapeBrouillon < 7 && d.statut === 'nouveau',
  };
}

function detail(ctx: Contexte, d: DemandeAdmission): AdmissionDetailDto {
  const db = ctx.db;
  const n = db.niveaux.find((x) => x.id === d.niveauId)!;
  const effectifs = new Map<string, number>();
  for (const i of db.inscriptions) if (i.active) effectifs.set(i.classeId, (effectifs.get(i.classeId) ?? 0) + 1);
  const frais = fraisPrevisionnels(db, d, n.cycle, dateDe(ctx.maintenant)).map((l) => ({ libelle: l.frais.libelle + (l.frais.periodicite === 'unique' ? '' : ` · ${l.echeance.libelle}`), montant: l.montant, remise: l.remise, echeance: l.echeance.date }));
  return {
    demande: d,
    niveauNom: n.libelle,
    cycle: n.cycle,
    ageAu31Decembre: ageAu31Decembre(d.enfant.dateNaissance, anneeRentree(db)),
    ageMinimal: n.ageMin,
    transitions: TRANSITIONS_ADMISSION[d.statut],
    classesProposees: db.classes.filter((c) => c.niveauId === d.niveauId).map((c) => ({ id: c.id, nom: c.nom, effectif: effectifs.get(c.id) ?? 0, capacite: c.capacite })),
    fratrie: fratrieDeDemande(db, d).map((e) => ({ id: e.id, nom: `${e.prenom} ${e.nom}`, classe: db.classes.find((c) => c.id === db.inscriptions.find((i) => i.eleveId === e.id && i.active)?.classeId)?.nom ?? '' })),
    frais,
    piecesManquantes: d.pieces.filter((p) => p.obligatoire && !p.recue).map((p) => TYPES_DOCUMENT[p.type] ?? p.type),
  };
}

function valider(ctx: Contexte, b: Partial<DemandeAdmission>, existante?: DemandeAdmission): void {
  const db = ctx.db;
  const e = b.enfant ?? existante?.enfant;
  if (!e?.nom?.trim() || !e.prenom?.trim()) throw invalide("Le nom et le prénom de l'enfant sont obligatoires");
  if (!e.dateNaissance) throw invalide('La date de naissance est obligatoire');
  if (e.dateNaissance > dateDe(ctx.maintenant)) throw invalide('La date de naissance ne peut pas être dans le futur');
  const niveauId = b.niveauId ?? existante?.niveauId;
  const niveau = db.niveaux.find((n) => n.id === niveauId);
  if (!niveau) throw invalide('Le niveau demandé est obligatoire');
  ctx.exigerSurCycle('admissions', 'gerer', niveau.cycle);
  const age = ageAu31Decembre(e.dateNaissance, anneeRentree(db));
  const derogation = b.derogationAge ?? existante?.derogationAge;
  if (niveau.ageMin && age < niveau.ageMin && !derogation) {
    throw invalide(`Âge insuffisant pour ${niveau.libelle} : ${age} an${age > 1 ? 's' : ''} au 31/12, minimum ${niveau.ageMin} ans. Une dérogation de la direction est nécessaire.`, { code: 'age_minimal', ageMin: niveau.ageMin, age });
  }
  if (derogation && !ctx.aPermission('admissions.decider')) throw invalide("Seule la direction peut accorder une dérogation d'âge.");
  const resp = b.responsables ?? existante?.responsables ?? [];
  if (!resp.length || !resp[0].nom?.trim()) throw invalide('Un responsable principal est obligatoire');
  for (const r of resp) if (r.telephone && !TEL.test(r.telephone.trim())) throw invalide('Numéro de téléphone invalide : format +223 XX XX XX XX');
  if (!resp[0].telephone) throw invalide('Le téléphone du responsable principal est obligatoire');
}

function historiser(ctx: Contexte, d: DemandeAdmission, statut: StatutAdmission, commentaire?: string): void {
  d.statut = statut;
  d.majLe = ctx.maintenant;
  d.historique.push({ date: ctx.maintenant, statut, auteurId: ctx.auteur.id, commentaire });
}

export const ROUTES_ADMISSIONS: Route[] = [
  {
    methode: 'GET',
    motif: '/admissions',
    handler: (ctx) => {
      ctx.exiger('admissions', 'consulter');
      const cycles = new Set(ctx.cyclesVisibles.filter((c) => ctx.peutSurCycle('admissions', 'consulter', c)));
      return ctx.db.admissions.map((d) => liste(ctx, d)).filter((l) => cycles.has(l.cycle));
    },
  },
  { methode: 'GET', motif: '/admissions/:id', handler: (ctx) => detail(ctx, demande(ctx, ctx.params['id'])) },
  {
    methode: 'POST',
    motif: '/admissions',
    handler: (ctx) => {
      const b = ctx.body as Partial<DemandeAdmission>;
      valider(ctx, b);
      const niveau = ctx.db.niveaux.find((n) => n.id === b.niveauId)!;
      const e = b.enfant!;
      const doublon = ctx.db.eleves.find((x) => x.nom.toLowerCase() === e.nom.trim().toLowerCase() && x.prenom.toLowerCase() === e.prenom.trim().toLowerCase() && x.dateNaissance === e.dateNaissance);
      const enCours = ctx.db.admissions.find((x) => x.enfant.nom.toLowerCase() === e.nom.trim().toLowerCase() && x.enfant.prenom.toLowerCase() === e.prenom.trim().toLowerCase() && x.enfant.dateNaissance === e.dateNaissance && !['refuse', 'abandonne'].includes(x.statut));
      if (doublon) throw conflit(`${doublon.prenom} ${doublon.nom} existe déjà (${doublon.matricule}). Vérifiez avant de créer un doublon.`, { code: 'doublon_eleve', eleveId: doublon.id });
      if (enCours) throw conflit(`Une demande est déjà en cours pour ce candidat (${enCours.numero}).`, { code: 'doublon_demande', demandeId: enCours.id });
      const requises = ctx.db.parametres.piecesParCycle[niveau.cycle] ?? [];
      const n = ctx.prochain('demandes');
      const d: DemandeAdmission = {
        id: ctx.id('adm'),
        numero: `ADM-${anneeRentree(ctx.db) + 1}-${String(n).padStart(3, '0')}`,
        enfant: { ...e, nom: e.nom.trim(), prenom: e.prenom.trim(), lieuNaissance: e.lieuNaissance ?? '', adresse: e.adresse ?? '' },
        niveauId: niveau.id,
        responsables: (b.responsables ?? []).map((r, i) => ({ ...r, telephone: normaliserTel(r.telephone), principal: i === 0 })),
        scolariteAnterieure: b.scolariteAnterieure ?? { etablissement: '', derniereClasse: '', annee: '' },
        pieces: b.pieces ?? requises.map((t) => ({ type: t, obligatoire: true, recue: false })),
        classeId: b.classeId,
        remises: b.remises ?? [],
        statut: 'nouveau',
        derogationAge: b.derogationAge,
        source: 'secretariat',
        etapeBrouillon: b.etapeBrouillon ?? 1,
        creeLe: ctx.maintenant,
        majLe: ctx.maintenant,
        historique: [{ date: ctx.maintenant, statut: 'nouveau', auteurId: ctx.auteur.id }],
      };
      ctx.db.admissions.unshift(d);
      ctx.journaliser("Création d'une demande d'admission", `${d.numero} · ${d.enfant.prenom} ${d.enfant.nom}`);
      return detail(ctx, d);
    },
  },
  {
    methode: 'PUT',
    motif: '/admissions/:id',
    handler: (ctx) => {
      const d = demande(ctx, ctx.params['id'], 'gerer');
      if (['inscrit', 'refuse', 'abandonne'].includes(d.statut)) throw conflit('Cette demande est clôturée et ne peut plus être modifiée.');
      const b = ctx.body as Partial<DemandeAdmission>;
      valider(ctx, b, d);
      if (b.enfant) d.enfant = { ...d.enfant, ...b.enfant };
      if (b.niveauId) d.niveauId = b.niveauId;
      if (b.responsables) d.responsables = b.responsables.map((r, i) => ({ ...r, telephone: normaliserTel(r.telephone), principal: i === 0 }));
      if (b.scolariteAnterieure) d.scolariteAnterieure = b.scolariteAnterieure;
      if (b.pieces) d.pieces = b.pieces;
      if (b.classeId !== undefined) d.classeId = b.classeId || undefined;
      if (b.remises) d.remises = b.remises;
      if (b.derogationAge !== undefined) d.derogationAge = b.derogationAge;
      if (b.etapeBrouillon !== undefined) d.etapeBrouillon = Math.max(d.etapeBrouillon, b.etapeBrouillon);
      d.majLe = ctx.maintenant;
      return detail(ctx, d);
    },
  },
  {
    methode: 'POST',
    motif: '/admissions/:id/pieces',
    handler: (ctx) => {
      const d = demande(ctx, ctx.params['id'], 'gerer');
      const { type, recue } = ctx.body as { type: string; recue: boolean };
      const p = d.pieces.find((x) => x.type === type);
      if (!p) throw introuvable('Pièce inconnue');
      p.recue = recue;
      d.majLe = ctx.maintenant;
      return detail(ctx, d);
    },
  },
  {
    methode: 'POST',
    motif: '/admissions/:id/transition',
    handler: (ctx) => {
      const d = demande(ctx, ctx.params['id'], 'gerer');
      const { statut, motif, classeId } = ctx.body as { statut: StatutAdmission; motif?: string; classeId?: string };
      const niveau = ctx.db.niveaux.find((n) => n.id === d.niveauId)!;
      const permis = TRANSITIONS_ADMISSION[d.statut];
      // Inscription directe : permise depuis tout statut non clôturé si les conditions sont réunies.
      const direct = statut === 'inscrit' && !['inscrit', 'refuse', 'abandonne'].includes(d.statut);
      if (!permis.includes(statut) && !direct) throw conflit(`Passage impossible : « ${STATUTS_ADMISSION[d.statut].libelle} » → « ${STATUTS_ADMISSION[statut].libelle} »`);
      if ((statut === 'refuse' || statut === 'abandonne') && !motif?.trim()) throw invalide('Le motif est obligatoire');
      if (['accepte', 'inscrit', 'refuse'].includes(statut)) ctx.exigerPermission('admissions.decider', "Décider d'une admission demande la permission « Décider des admissions ».");

      if (statut === 'accepte' || statut === 'inscrit') {
        const manquantes = d.pieces.filter((p) => p.obligatoire && !p.recue).map((p) => TYPES_DOCUMENT[p.type] ?? p.type);
        if (manquantes.length) throw invalide(`Pièces obligatoires manquantes : ${manquantes.join(', ')}`, { code: 'pieces_manquantes', manquantes });
      }
      if (statut === 'inscrit') {
        const cid = classeId ?? d.classeId;
        const classe = ctx.db.classes.find((c) => c.id === cid);
        if (!classe) throw invalide("Choisissez une classe d'affectation");
        if (classe.niveauId !== d.niveauId) throw invalide(`La classe ${classe.nom} ne correspond pas au niveau demandé (${niveau.libelle}).`);
        const effectif = ctx.db.inscriptions.filter((i) => i.active && i.classeId === classe.id).length;
        if (effectif >= classe.capacite) throw conflit(`${classe.nom} est complète (${effectif}/${classe.capacite}). Choisissez une autre classe.`, { code: 'classe_complete' });
        if (d.statut !== 'accepte') historiser(ctx, d, 'accepte', 'Acceptation lors de l\'inscription');
        const eleve = inscrireDepuisDemande(ctx, d, classe);
        d.classeId = classe.id;
        d.eleveId = eleve.id;
        historiser(ctx, d, 'inscrit', `Matricule ${eleve.matricule}`);
        ctx.journaliser('Inscription d\'un élève', `${eleve.prenom} ${eleve.nom} · ${classe.nom}`, undefined, eleve.matricule);
        const p = d.responsables[0];
        ctx.envoyer({ canal: 'sms', destinataire: `${p.prenom} ${p.nom}`, telephone: normaliserTel(p.telephone), evenement: 'Inscription confirmée', contenu: `Bienvenue à ${ctx.db.etablissement.nomCourt} ! ${eleve.prenom} est inscrit(e) en ${classe.nom}. Matricule ${eleve.matricule}.` });
        return { ...detail(ctx, d), eleveId: eleve.id };
      }
      historiser(ctx, d, statut, motif?.trim());
      if (d.responsables[0]) {
        const p = d.responsables[0];
        const messages: Partial<Record<StatutAdmission, string>> = {
          a_completer: `${d.enfant.prenom} : dossier à compléter. Pièces manquantes : ${d.pieces.filter((x) => x.obligatoire && !x.recue).map((x) => TYPES_DOCUMENT[x.type]).join(', ') || 'aucune'}.`,
          accepte: `Bonne nouvelle : la demande d'admission de ${d.enfant.prenom} est acceptée. Les frais d'inscription sont à régler pour finaliser.`,
          refuse: `Nous regrettons de ne pouvoir donner suite à la demande d'admission de ${d.enfant.prenom}.`,
        };
        if (messages[statut]) ctx.envoyer({ canal: 'sms', destinataire: `${p.prenom} ${p.nom}`, telephone: normaliserTel(p.telephone), evenement: `Admission · ${STATUTS_ADMISSION[statut].libelle}`, contenu: messages[statut]! });
      }
      ctx.journaliser("Changement d'étape d'admission", `${d.numero} · ${d.enfant.prenom} ${d.enfant.nom}`, undefined, STATUTS_ADMISSION[statut].libelle);
      return detail(ctx, d);
    },
  },
];

