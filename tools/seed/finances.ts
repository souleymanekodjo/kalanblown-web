import type { CycleCode } from '../../src/app/ms-scolarite/util-modeles/cycles';
import type {
  Eleve,
  Frais,
  LigneEcheancier,
  ModePaiement,
  Paiement,
  Relance,
  Responsable,
  SessionCaisse,
} from '../../src/app/ms-scolarite/util-modeles/modeles';
import { AUJOURDHUI, DEF_CLASSES, NIVEAUX } from './structure';
import { Prng, ajouterJours, jourSemaine, pad } from './prng';
import { joursOuvres } from './presences';

export interface ResultatFinances {
  echeancier: LigneEcheancier[];
  paiements: Paiement[];
  relances: Relance[];
  sessionsCaisse: SessionCaisse[];
  compteurs: Record<string, number>;
}

const MODES: ModePaiement[] = ['especes', 'especes', 'especes', 'especes', 'especes', 'orange_money', 'orange_money', 'orange_money', 'moov_money', 'virement', 'virement'];

export function genererFinances(
  rng: Prng,
  fraisListe: Frais[],
  eleves: Eleve[],
  classeDe: Map<string, string>,
  familles: Map<string, string[]>,
  responsables: Responsable[],
): ResultatFinances {
  const echeancier: LigneEcheancier[] = [];
  const parEleve = new Map<string, LigneEcheancier[]>();
  const cycleDe = (eleveId: string): CycleCode => DEF_CLASSES.find((c) => c.id === classeDe.get(eleveId))!.cycle;
  const niveauDe = (eleveId: string) => DEF_CLASSES.find((c) => c.id === classeDe.get(eleveId))!.niveauId;
  const dateInscription = new Map(eleves.map((e) => [e.id, e.dateInscription]));

  // Rang dans la fratrie : l'aîné (niveau le plus élevé) paie plein tarif, les suivants ont la remise fratrie (10 %).
  const rangFratrie = new Map<string, number>();
  for (const [, ids] of familles) {
    [...ids].sort((a, b) => (NIVEAUX.find((n) => n.id === niveauDe(b))?.ordre ?? 0) - (NIVEAUX.find((n) => n.id === niveauDe(a))?.ordre ?? 0)).forEach((id, i) => rangFratrie.set(id, i + 1));
  }

  const abonnes = new Set<string>(); // cantine et transport
  for (const e of eleves) {
    const cycle = cycleDe(e.id);
    const lignes: LigneEcheancier[] = [];
    const nv = niveauDe(e.id);
    for (const f of fraisListe) {
      if (f.cycle !== cycle || !f.niveauIds.includes(nv)) continue;
      if (f.optionnel) {
        const taux = f.type === 'cantine' ? 0.45 : 0.2;
        const cle = `${e.id}|${f.type}`;
        if (rng.suivant() >= taux && !abonnes.has(cle)) continue;
        abonnes.add(cle);
      }
      f.echeances.forEach((ech, i) => {
        const remise = f.type === 'scolarite' && (rangFratrie.get(e.id) ?? 1) >= 2 ? Math.round(f.montant * 0.1) : 0;
        lignes.push({
          id: `ech-${e.id}-${f.id.replace('fr-', '')}-${i + 1}`,
          eleveId: e.id,
          fraisId: f.id,
          libelle: f.periodicite === 'unique' ? f.libelle : `${f.libelle} · ${ech.libelle}`,
          type: f.type,
          montant: f.montant,
          remise,
          motifRemise: remise ? 'Remise fratrie' : undefined,
          echeance: f.type === 'inscription' ? (dateInscription.get(e.id)! > '2026-09-30' ? dateInscription.get(e.id)! : '2026-09-30') : ech.date,
          paye: 0,
        });
      });
    }
    parEleve.set(e.id, lignes);
    echeancier.push(...lignes);
  }

  // ------------------------------------------------------------ Débiteurs
  const payeurs = [...familles.keys()];
  const aT1 = (payeur: string) => ['primaire', 'college', 'lycee'].includes(cycleDe(familles.get(payeur)![0]));
  const melange = rng.melanger(payeurs.filter(aT1));
  const debiteurs = new Set(melange.slice(0, 29));
  const virementsEnAttente = new Set(melange.slice(29, 37));
  const joursNov = joursOuvres('2026-11-02', AUJOURDHUI);
  const joursOct1 = joursOuvres('2026-10-01', '2026-10-15');
  const joursOct2 = joursOuvres('2026-10-16', '2026-10-30');

  const paiementsBruts = new Map<string, { payeur: string; date: string; mode: ModePaiement; lignes: { ligne: LigneEcheancier; montant: number }[] }>();
  const enregistrer = (payeur: string, date: string, mode: ModePaiement, ligne: LigneEcheancier, montant: number) => {
    const cle = `${payeur}|${date}|${mode}`;
    const p = paiementsBruts.get(cle) ?? { payeur, date, mode, lignes: [] };
    p.lignes.push({ ligne, montant });
    paiementsBruts.set(cle, p);
    ligne.paye += montant;
  };

  for (const [payeur, ids] of familles) {
    const mode = rng.choisir(MODES);
    const debiteur = debiteurs.has(payeur);
    const vir = virementsEnAttente.has(payeur);
    for (const id of ids) {
      for (const l of parEleve.get(id) ?? []) {
        if (l.echeance > AUJOURDHUI) continue; // pas encore due
        const du = l.montant - l.remise;
        // Frais d'inscription : payés à l'inscription.
        if (l.type === 'inscription') {
          enregistrer(payeur, l.echeance > '2026-09-30' ? l.echeance : ajouterJours('2026-09-01', rng.entier(0, 28)), mode === 'virement' ? 'especes' : mode, l, du);
          continue;
        }
        if (l.type === 'scolarite' && l.echeance === '2026-10-15') {
          if (vir) continue; // virement reçu, à rapprocher
          if (debiteur && rng.proba(0.5)) {
            if (rng.proba(0.6)) enregistrer(payeur, rng.choisir(joursOct2), mode, l, Math.round((du * rng.choisir([0.5, 0.6, 0.7])) / 500) * 500);
            continue;
          }
          const r = rng.suivant();
          const date = r < 0.6 ? rng.choisir(joursOct1) : r < 0.9 ? rng.choisir(joursOct2) : rng.choisir(joursNov);
          enregistrer(payeur, date, mode, l, du);
          continue;
        }
        // Frais mensuels : octobre (échéance 05/10) et novembre (échéance 05/11).
        if (debiteur && (l.echeance === '2026-11-05' || l.echeance === '2026-10-05') && l.type !== 'transport' && rng.proba(0.55)) continue;
        if (l.echeance === '2026-10-05') enregistrer(payeur, ajouterJours(l.echeance, rng.entier(-3, 9)), mode, l, du);
        else if (l.echeance === '2026-11-05') enregistrer(payeur, rng.choisir(joursNov.filter((d) => d <= '2026-11-20' && d >= '2026-11-02')), mode, l, du);
        else enregistrer(payeur, ajouterJours(l.echeance, rng.entier(0, 10)), mode, l, du);
      }
    }
  }

  // ------------------------------------------------------------ Paiements numérotés (chronologique)
  const liste = [...paiementsBruts.values()].sort((a, b) => a.date.localeCompare(b.date));
  const compteurs = { rec: 0, mm: 0, vir: 0 };
  const respParId = new Map(responsables.map((r) => [r.id, r]));
  const paiements: Paiement[] = [];
  const heureAlea = () => `${pad(rng.entier(8, 16))}:${pad(rng.entier(0, 59))}`;
  for (const p of liste) {
    const r = respParId.get(p.payeur)!;
    const modeEffectif = p.mode;
    let reference: string;
    const mmaa = `${p.date.slice(2, 4)}${p.date.slice(5, 7)}`;
    if (modeEffectif === 'orange_money' || modeEffectif === 'moov_money') reference = `MM-${pad(++compteurs.mm, 5)}`;
    else if (modeEffectif === 'virement') reference = `VIR-${pad(++compteurs.vir, 4)}`;
    else reference = `REC-${mmaa}-${pad(++compteurs.rec, 4)}`;
    paiements.push({
      id: `pay-${paiements.length + 1}`,
      reference,
      dateHeure: `${p.date}T${heureAlea()}`,
      responsableId: p.payeur,
      eleveIds: [...new Set(p.lignes.map((l) => l.ligne.eleveId))],
      payeur: `${r.prenom} ${r.nom}`,
      mode: modeEffectif,
      telephone: modeEffectif === 'orange_money' || modeEffectif === 'moov_money' ? r.telephone : undefined,
      montant: p.lignes.reduce((a, l) => a + l.montant, 0),
      encaisseParId: modeEffectif === 'orange_money' || modeEffectif === 'moov_money' ? undefined : rng.proba(0.8) ? 'mb-diarra' : 'mb-sidibe',
      statut: 'valide',
      affectations: p.lignes.map((l) => ({ ligneId: l.ligne.id, montant: l.montant })),
    });
  }

  // Virements reçus mais non rapprochés (8) : montant d'un T1, libellé bancaire sans élève associé.
  let k = 0;
  for (const payeur of virementsEnAttente) {
    const r = respParId.get(payeur)!;
    const eleveId = familles.get(payeur)![0];
    const ligne = (parEleve.get(eleveId) ?? []).find((l) => l.type === 'scolarite' && l.echeance === '2026-10-15');
    if (!ligne) continue;
    k++;
    paiements.push({
      id: `pay-vir-${k}`,
      reference: `VIR-${pad(++compteurs.vir, 4)}`,
      dateHeure: `${rng.choisir(joursOct2.concat(joursNov))}T${heureAlea()}`,
      eleveIds: [],
      payeur: `${r.prenom} ${r.nom}`,
      mode: 'virement',
      montant: ligne.montant - ligne.remise,
      statut: 'a_rapprocher',
      affectations: [],
      libelleBancaire: rng.choisir([`VIR ${r.nom.toUpperCase()} SCOLARITE T1`, `VIREMENT ${r.prenom.toUpperCase()} ${r.nom.toUpperCase()} FRAIS ECOLE`, `${r.nom.toUpperCase()} FAMILLE T1 BAOBABS`]),
      responsableId: undefined,
    });
  }

  // Un paiement Mobile Money en cours (démo de l'expiration à 15 min, 08:30 → 08:45).
  const exemple = [...familles.entries()].find(([payeur]) => debiteurs.has(payeur));
  if (exemple) {
    const r = respParId.get(exemple[0])!;
    const ligne = (parEleve.get(exemple[1][0]) ?? []).find((l) => l.paye < l.montant - l.remise && l.echeance <= AUJOURDHUI);
    if (ligne) {
      paiements.push({
        id: 'pay-mm-cours',
        reference: `MM-${pad(++compteurs.mm, 5)}`,
        dateHeure: `${AUJOURDHUI}T08:30`,
        responsableId: exemple[0],
        eleveIds: [ligne.eleveId],
        payeur: `${r.prenom} ${r.nom}`,
        mode: 'orange_money',
        telephone: r.telephone,
        montant: ligne.montant - ligne.remise - ligne.paye,
        statut: 'en_cours',
        affectations: [{ ligneId: ligne.id, montant: ligne.montant - ligne.remise - ligne.paye }],
        expireLe: `${AUJOURDHUI}T08:45`,
      });
    }
  }

  // Un paiement annulé (avec contre-reçu).
  const aAnnuler = paiements.find((p) => p.mode === 'especes' && p.statut === 'valide' && p.dateHeure > '2026-11-10');
  if (aAnnuler) {
    aAnnuler.statut = 'annule';
    aAnnuler.annulation = { date: '2026-11-17T10:05', parId: 'mb-diarra', motif: 'Erreur de saisie du montant', contreRecu: `ANN-${aAnnuler.reference}` };
    for (const a of aAnnuler.affectations) {
      const l = echeancier.find((x) => x.id === a.ligneId)!;
      l.paye -= a.montant;
    }
    // Le paiement corrigé a été ressaisi.
  }

  // ------------------------------------------------------------ Relances automatiques J+7 et J+15 pour les débiteurs
  const relances: Relance[] = [];
  let r = 0;
  for (const payeur of [...debiteurs, ...virementsEnAttente]) {
    const resp = respParId.get(payeur)!;
    const lignesDues = (familles.get(payeur) ?? []).flatMap((id) => parEleve.get(id) ?? []).filter((l) => l.echeance < AUJOURDHUI && l.paye < l.montant - l.remise);
    if (!lignesDues.length) continue;
    const reste = lignesDues.reduce((a, l) => a + (l.montant - l.remise - l.paye), 0);
    const echeance = lignesDues.map((l) => l.echeance).sort()[0];
    for (const jours of [7, 15]) {
      const date = ajouterJours(echeance, jours);
      if (date <= AUJOURDHUI) relances.push({ id: `rel-${++r}`, responsableId: payeur, date: `${date}T07:00`, canal: resp.aApplication ? 'app' : 'sms', montant: reste, automatique: true });
    }
  }

  // ------------------------------------------------------------ Caisse
  const sessionsCaisse: SessionCaisse[] = [];
  const joursCaisse = joursOuvres('2026-11-09', AUJOURDHUI);
  for (const j of joursCaisse) {
    const especesDuJour = paiements.filter((p) => p.dateHeure.startsWith(j) && p.mode === 'especes' && p.statut !== 'annule').reduce((a, p) => a + p.montant, 0);
    const fond = 50_000;
    const cloturee = j < AUJOURDHUI;
    const ecart = cloturee ? (rng.proba(0.2) ? rng.choisir([-500, -1000, 500]) : 0) : undefined;
    sessionsCaisse.push({
      id: `cs-${j}`,
      date: j,
      caissierId: 'mb-diarra',
      ouverteLe: `${j}T07:45`,
      fondInitial: fond,
      clotureeLe: cloturee ? `${j}T17:00` : undefined,
      especesComptees: cloturee ? fond + especesDuJour + (ecart ?? 0) : undefined,
      ecart,
    });
  }
  void jourSemaine;
  return { echeancier, paiements, relances, sessionsCaisse, compteurs: { recus: compteurs.rec, mobileMoney: compteurs.mm, virements: compteurs.vir } };
}
