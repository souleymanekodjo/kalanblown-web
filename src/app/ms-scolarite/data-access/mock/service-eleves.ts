import { estImpaye, resteAPayerLigne, statutLigne, tauxPresence, ecartJoursIso } from '../../util-calculs/calculs';
import { Db } from '../../util-modeles/db';
import { ActiviteDto, FicheEleveDto, LigneFinanceFiche, ResponsableFicheDto, StatutDossier } from '../../util-modeles/dto';
import { Classe, Eleve } from '../../util-modeles/modeles';
import { TYPES_DOCUMENT } from '../../util-modeles/libelles';
import { resultatsClasse } from './service-notes';

export function classeDeEleve(db: Db, eleveId: string): Classe | undefined {
  const i = db.inscriptions.find((x) => x.eleveId === eleveId && x.active);
  return i ? db.classes.find((c) => c.id === i.classeId) : undefined;
}

export function lignesEleve(db: Db, eleveId: string) {
  return db.echeancier.filter((l) => l.eleveId === eleveId);
}

/** Total restant dû, dont la part en impayé (au-delà du délai de tolérance). */
export function soldeEleve(db: Db, eleveId: string): { du: number; impaye: number } {
  const auj = db.maintenant.slice(0, 10);
  let du = 0;
  let impaye = 0;
  for (const l of lignesEleve(db, eleveId)) {
    const reste = resteAPayerLigne(l);
    if (l.echeance <= auj) du += reste;
    if (estImpaye(l, auj, db.parametres.finances.joursImpaye)) impaye += reste;
  }
  return { du, impaye };
}

export function piecesManquantes(db: Db, eleve: Eleve, classe?: Classe): string[] {
  if (!classe) return [];
  const requis = db.parametres.piecesParCycle[classe.cycle] ?? [];
  const docs = db.documents.filter((d) => d.eleveId === eleve.id);
  return requis.filter((t) => !docs.some((d) => d.type === t)).map((t) => TYPES_DOCUMENT[t] ?? t);
}

export function statutDossier(db: Db, eleve: Eleve): StatutDossier {
  if (eleve.etat === 'archive') return 'archive';
  if (eleve.etat === 'sorti') return 'sorti';
  if (soldeEleve(db, eleve.id).impaye > 0) return 'impaye';
  if (piecesManquantes(db, eleve, classeDeEleve(db, eleve.id)).length) return 'incomplet';
  if (ecartJoursIso(eleve.dateInscription, db.maintenant) <= 30) return 'nouveau';
  return 'ok';
}

export function responsablesFiche(db: Db, eleve: Eleve): ResponsableFicheDto[] {
  return eleve.responsables
    .flatMap((l) => {
      const r = db.responsables.find((x) => x.id === l.responsableId);
      return r ? [{ ...r, principal: l.principal, payeur: l.payeur }] : [];
    })
    .sort((a, b) => Number(b.principal) - Number(a.principal));
}

export function activitesEleve(db: Db, eleve: Eleve, classe?: Classe): ActiviteDto[] {
  const res: ActiviteDto[] = [];
  for (const p of db.paiements) {
    if (!p.eleveIds.includes(eleve.id) || p.statut === 'a_rapprocher' || p.statut === 'expire') continue;
    res.push({
      id: p.id,
      date: p.dateHeure,
      titre: p.statut === 'annule' ? `Paiement annulé · ${p.montant.toLocaleString('fr-FR')} FCFA` : `Paiement reçu · ${p.montant.toLocaleString('fr-FR')} FCFA`,
      detail: `${p.reference} · ${p.mode.replace('_', ' ')} · ${p.payeur}`,
      categorie: 'finances',
    });
  }
  if (classe) {
    const appels = new Map(db.appels.filter((a) => a.classeId === classe.id).map((a) => [a.id, a]));
    for (const p of db.presences) {
      if (p.eleveId !== eleve.id) continue;
      const a = appels.get(p.appelId);
      if (!a || (a.creneau !== 'matin' && a.date !== db.maintenant.slice(0, 10) && classe.cycle !== 'college' && classe.cycle !== 'lycee')) continue;
      if (classe.cycle === 'college' || classe.cycle === 'lycee') {
        if (res.some((r) => r.id === `pr-${a.date}`)) continue;
      }
      const lib = p.statut === 'retard' ? 'Retard enregistré' : 'Absence enregistrée';
      res.push({
        id: classe.cycle === 'college' || classe.cycle === 'lycee' ? `pr-${a.date}` : p.id,
        date: `${a.date}T${a.debut}`,
        titre: p.justification?.statut === 'acceptee' ? `${lib} · justifiée (${p.justification.motif})` : lib,
        detail: p.justification?.statut === 'en_attente' ? 'Justificatif reçu, en attente de décision' : p.justification ? `Justifiée par ${p.justification.source === 'famille' ? 'la famille' : 'le secrétariat'}` : 'Sans justificatif',
        categorie: 'presence',
      });
    }
  }
  for (const d of db.documents) {
    if (d.eleveId === eleve.id) res.push({ id: d.id, date: `${d.dateReception}T09:00`, titre: `Document reçu · ${d.nom}`, detail: d.dateExpiration ? `Valable jusqu'au ${d.dateExpiration.split('-').reverse().join('/')}` : 'Dossier administratif', categorie: 'documents' });
  }
  for (const m of db.messages) {
    if (m.eleveId === eleve.id) res.push({ id: m.id, date: m.dateHeure, titre: m.sens === 'famille' ? 'Message de la famille' : 'Message envoyé à la famille', detail: m.contenu.slice(0, 120), categorie: 'communication' });
  }
  const ins = db.inscriptions.filter((i) => i.eleveId === eleve.id);
  for (const i of ins) {
    const c = db.classes.find((x) => x.id === i.classeId);
    res.push({ id: i.id, date: `${i.date}T08:00`, titre: `Inscription en ${c?.nom ?? 'classe'}`, detail: i.motifChangement ?? `Année ${db.annees.find((a) => a.id === i.anneeId)?.libelle ?? ''}`, categorie: 'scolarite' });
  }
  if (classe && (classe.cycle === 'primaire' || classe.cycle === 'college' || classe.cycle === 'lycee')) {
    const evals = new Map(db.evaluations.filter((e) => e.classeId === classe.id).map((e) => [e.id, e]));
    for (const n of db.notes) {
      if (n.eleveId !== eleve.id || n.valeur === null) continue;
      const ev = evals.get(n.evaluationId);
      if (ev && ev.type !== 'composition') {
        const mat = db.matieres.find((m) => m.id === ev.matiereId);
        res.push({ id: n.id, date: `${ev.date}T12:00`, titre: `Note ajoutée · ${mat?.nom ?? ''} ${n.valeur}/${ev.bareme}`, detail: ev.libelle, categorie: 'scolarite' });
      }
    }
  }
  return res.sort((a, b) => b.date.localeCompare(a.date));
}

export function ficheEleve(db: Db, eleve: Eleve): FicheEleveDto {
  const classe = classeDeEleve(db, eleve.id);
  const auj = db.maintenant.slice(0, 10);
  const alerte = db.parametres.documents.alerteExpirationJours;
  const documents = db.documents
    .filter((d) => d.eleveId === eleve.id)
    .map((d) => ({
      ...d,
      statut: !d.dateExpiration ? ('valide' as const) : d.dateExpiration < auj ? ('expire' as const) : ecartJoursIso(auj, d.dateExpiration) <= alerte ? ('expire_bientot' as const) : ('valide' as const),
    }));

  // Présence depuis le début des appels de l'année
  const depuis = '2026-10-01';
  const appelsClasse = classe ? db.appels.filter((a) => a.classeId === classe.id && a.statut === 'valide' && a.date >= depuis) : [];
  const idsAppels = new Set(appelsClasse.map((a) => a.id));
  const appelDe = new Map(appelsClasse.map((a) => [a.id, a]));
  const presences = db.presences.filter((p) => p.eleveId === eleve.id && idsAppels.has(p.appelId));
  const absences = presences.filter((p) => p.statut === 'absent' || p.statut === 'excuse');
  const retards = presences.filter((p) => p.statut === 'retard');
  const jourAbs = (p: (typeof presences)[number]) => appelDe.get(p.appelId)!.date;
  const absJust = absences.filter((p) => p.justification?.statut === 'acceptee');
  const unique = <T,>(l: T[], cle: (x: T) => string) => [...new Map(l.map((x) => [cle(x), x])).values()];
  const appelsAuj = appelsClasse.filter((a) => a.date === auj);
  const pAuj = presences.find((p) => appelDe.get(p.appelId)?.date === auj);
  const taux = classe ? tauxPresence(appelsClasse.length, absences.length) : null;

  // Résultats de la période courante
  let resultats: FicheEleveDto['resultats'] = null;
  const periode = db.periodes.find((p) => p.debut <= auj && auj <= p.fin) ?? db.periodes[0];
  if (classe && ['primaire', 'college', 'lycee'].includes(classe.cycle) && periode) {
    const rc = resultatsClasse(db, classe.id, periode.id);
    const mine = rc.eleves.find((e) => e.eleveId === eleve.id);
    if (mine) {
      const circuit = db.circuits.find((c) => c.classeId === classe.id && c.periodeId === periode.id);
      const notees = mine.lignes.filter((l) => l.moyenne !== null).sort((a, b) => b.moyenne! - a.moyenne!);
      resultats = {
        periode: periode.libelle,
        moyenne: mine.moyenne,
        provisoire: !circuit || circuit.etape < 4,
        rang: mine.rang ? `${mine.rang.rang === 1 ? '1er' : mine.rang.rang + 'e'}${mine.rang.exAequo ? ' ex' : ''}` : '—',
        effectif: rc.effectifClasse,
        moyenneClasse: rc.moyenneClasse,
        pointFort: notees[0] ? { matiereId: notees[0].matiereId, moyenne: notees[0].moyenne! } : undefined,
        aRenforcer: notees.length > 1 ? { matiereId: notees[notees.length - 1].matiereId, moyenne: notees[notees.length - 1].moyenne! } : undefined,
      };
    }
  }

  const finances: LigneFinanceFiche[] = lignesEleve(db, eleve.id)
    .sort((a, b) => a.echeance.localeCompare(b.echeance))
    .map((l) => ({ id: l.id, libelle: l.libelle, echeance: l.echeance, montant: l.montant, remise: l.remise, paye: l.paye, reste: resteAPayerLigne(l), statut: statutLigne(l, auj) }));

  return {
    eleve,
    classe: classe ?? null,
    statut: statutDossier(db, eleve),
    responsables: responsablesFiche(db, eleve),
    documents,
    piecesManquantes: piecesManquantes(db, eleve, classe),
    presence: {
      depuis,
      taux,
      absencesJustifiees: unique(absJust, jourAbs).map((p) => ({ date: jourAbs(p), motif: p.justification?.motif })),
      absencesNonJustifiees: unique(absences.filter((p) => !p.justification || p.justification.statut !== 'acceptee'), jourAbs).length,
      retards: unique(retards, jourAbs).map((p) => ({ date: jourAbs(p), justifie: p.justification?.statut === 'acceptee' })),
      aujourdhui: !appelsAuj.length ? 'non_appele' : pAuj ? (pAuj.statut === 'retard' ? 'retard' : 'absent') : 'present',
      heureArrivee: pAuj?.heureArrivee,
    },
    resultats,
    finances,
    soldeDu: soldeEleve(db, eleve.id).du,
    activites: activitesEleve(db, eleve, classe).slice(0, 60),
  };
}
