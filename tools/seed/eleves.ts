import type { CycleCode } from '../../src/app/ms-scolarite/util-modeles/cycles';
import type {
  Classe,
  DemandeAdmission,
  DocumentEleve,
  Eleve,
  Inscription,
  LienParente,
  PieceDemande,
  Responsable,
  TypeDocument,
} from '../../src/app/ms-scolarite/util-modeles/modeles';
import { DEF_CLASSES, ANNEE_ID, AUJOURDHUI, NIVEAUX } from './structure';
import { LIEUX_NAISSANCE, NOMS, PRENOMS_F, PRENOMS_M, PROFESSIONS, QUARTIERS } from './noms';
import { Prng, ajouterJours, pad } from './prng';

const AGE_PAR_NIVEAU: Record<string, number> = {
  'niv-cr2': 2, 'niv-cr3': 3, 'niv-ma1': 3, 'niv-ma2': 4, 'niv-ma3': 5,
  'niv-p1': 6, 'niv-p2': 7, 'niv-p3': 8, 'niv-p4': 9, 'niv-p5': 10, 'niv-p6': 11,
  'niv-c7': 12, 'niv-c8': 13, 'niv-c9': 14, 'niv-l10': 15, 'niv-l11': 16, 'niv-lT': 17,
};

export interface ResultatEleves {
  eleves: Eleve[];
  responsables: Responsable[];
  inscriptions: Inscription[];
  documents: DocumentEleve[];
  /** Capacité de chaque élève : niveau « scolaire » entre 0 et 1, pour les notes. */
  aptitude: Map<string, number>;
  familles: Map<string, string[]>; // responsable payeur → élèves
  classeDe: Map<string, string>;
  compteurs: Record<string, number>;
}

export function genererEleves(rng: Prng): ResultatEleves {
  const eleves: Eleve[] = [];
  const responsables: Responsable[] = [];
  const inscriptions: Inscription[] = [];
  const documents: DocumentEleve[] = [];
  const aptitude = new Map<string, number>();
  const familles = new Map<string, string[]>();
  const classeDe = new Map<string, string>();
  const compteurs: Record<string, number> = {};
  const telephones = new Set<string>();
  const sequences: Record<string, number> = {};

  const telephone = () => {
    for (;;) {
      const t = `+223${rng.choisir(['6', '7', '7', '9'])}${pad(rng.entier(0, 9999999), 7)}`;
      if (!telephones.has(t)) {
        telephones.add(t);
        return t;
      }
    }
  };

  interface Famille {
    nom: string;
    pere: Responsable;
    mere: Responsable;
    payeurId: string;
    quartier: string;
  }
  const famillesListe: Famille[] = [];
  let compteurResp = 0;

  const nouvelleFamille = (nomPere: string): Famille => {
    const quartier = rng.choisir(QUARTIERS);
    const mkResp = (lien: LienParente, nom: string, prenom: string, principal: boolean): Responsable => {
      const tel = telephone();
      const aApplication = rng.proba(0.78);
      return {
        id: `rp-${pad(++compteurResp, 4)}`,
        nom,
        prenom,
        lien,
        telephone: tel,
        whatsapp: rng.proba(0.7) ? tel : undefined,
        email: rng.proba(0.2) ? `${prenom}.${nom}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z.]/g, '') + '@mail.example.ml' : undefined,
        profession: rng.choisir(PROFESSIONS),
        canaux: aApplication ? ['app', 'sms'] : rng.proba(0.5) ? ['whatsapp', 'sms'] : ['sms'],
        aApplication,
      };
    };
    const pere = mkResp('Père', nomPere, rng.choisir(PRENOMS_M), true);
    const mere = mkResp('Mère', rng.choisir(NOMS), rng.choisir(PRENOMS_F), false);
    responsables.push(pere, mere);
    const f: Famille = { nom: nomPere, pere, mere, payeurId: rng.proba(0.55) ? pere.id : mere.id, quartier };
    famillesListe.push(f);
    return f;
  };

  const prefixe = (cycle: CycleCode) => (cycle === 'creche' ? 'CR' : cycle === 'maternelle' ? 'MA' : 'LB');

  for (const c of DEF_CLASSES) {
    const niveau = NIVEAUX.find((n) => n.id === c.niveauId)!;
    const age = AGE_PAR_NIVEAU[c.niveauId];
    for (let i = 0; i < c.effectif; i++) {
      const sexe: 'F' | 'M' = rng.proba(0.5) ? 'F' : 'M';
      // Fratrie : 22 % des élèves partagent la famille d'un élève déjà créé d'un autre niveau.
      let famille: Famille;
      const candidates = famillesListe.filter((f) => !familles.get(f.payeurId)?.some((eid) => classeDe.get(eid) === c.id));
      if (candidates.length > 20 && rng.proba(0.22)) famille = rng.choisir(candidates);
      else famille = nouvelleFamille(rng.choisir(NOMS));

      const num = eleves.length + 1;
      const id = `el-${pad(num, 4)}`;
      const anneeNaissance = 2026 - age - (rng.proba(0.45) ? 1 : 0);
      const mois = rng.entier(1, 12);
      const jour = rng.entier(1, 28);
      // Inscription : majorité des élèves déjà présents les années passées ; ~9 % de nouveaux (< 30 jours à 60 jours).
      const nouveau = rng.proba(0.09);
      const premiereAnnee = niveau.ordre <= 1 || nouveau;
      const anneeInscription = nouveau ? 2026 : Math.min(2026, Math.max(anneeNaissance + (c.cycle === 'creche' ? 2 : c.cycle === 'maternelle' ? 3 : 6), 2026 - rng.entier(0, Math.max(0, (niveau.ordre ?? 1) - 1))));
      const dateInscription = nouveau ? ajouterJours('2026-10-26', -rng.entier(0, 40)) : premiereAnnee && anneeInscription === 2026 ? ajouterJours('2026-09-14', rng.entier(0, 30)) : `${anneeInscription}-09-${pad(rng.entier(10, 28))}`;
      const cleSeq = `${prefixe(c.cycle)}-${anneeInscription}`;
      sequences[cleSeq] = (sequences[cleSeq] ?? 0) + 1;
      const matricule = `${prefixe(c.cycle)}-${anneeInscription}-${pad(sequences[cleSeq], 4)}`;

      const prenom = sexe === 'F' ? rng.choisir(PRENOMS_F) : rng.choisir(PRENOMS_M);
      const e: Eleve = {
        id,
        matricule,
        nom: famille.nom,
        prenom,
        sexe,
        dateNaissance: `${anneeNaissance}-${pad(mois)}-${pad(jour)}`,
        lieuNaissance: rng.choisir(LIEUX_NAISSANCE),
        adresse: `${famille.quartier}, Bamako`,
        responsables: [
          { responsableId: famille.pere.id, principal: famille.payeurId === famille.pere.id, payeur: famille.payeurId === famille.pere.id },
          { responsableId: famille.mere.id, principal: famille.payeurId === famille.mere.id, payeur: famille.payeurId === famille.mere.id },
        ],
        personnesAutorisees: [],
        sante: {
          allergies: rng.proba(0.1) ? rng.choisir(['Arachide', 'Pénicilline', 'Œuf', 'Lait de vache', 'Piqûres d\'insectes']) : '',
          traitements: rng.proba(0.03) ? 'Inhalateur (asthme)' : '',
          remarques: '',
          urgenceNom: `${famille.pere.prenom} ${famille.pere.nom}`,
          urgenceTelephone: famille.pere.telephone,
        },
        etat: 'actif',
        dateInscription,
        redoublant: !premiereAnnee && rng.proba(0.06),
        consentementPhotos: rng.proba(0.85),
      };
      if (c.cycle === 'creche' || c.cycle === 'maternelle') {
        const fam = [famille.pere, famille.mere];
        e.personnesAutorisees.push({ id: `pa-${id}-1`, nom: `${fam[1].prenom} ${fam[1].nom}`, lien: 'Mère', telephone: fam[1].telephone });
        e.personnesAutorisees.push({ id: `pa-${id}-2`, nom: `${rng.choisir(PRENOMS_F)} ${famille.nom}`, lien: rng.choisir(['Tante', 'Grand-mère', 'Nounou']), telephone: telephone() });
        if (rng.proba(0.5)) e.personnesAutorisees.push({ id: `pa-${id}-3`, nom: `${rng.choisir(PRENOMS_M)} ${famille.nom}`, lien: rng.choisir(['Oncle', 'Frère aîné', 'Chauffeur']), telephone: telephone() });
      } else if (rng.proba(0.35)) {
        e.personnesAutorisees.push({ id: `pa-${id}-1`, nom: `${rng.choisir(PRENOMS_M)} ${famille.nom}`, lien: 'Oncle', telephone: telephone() });
      }
      eleves.push(e);
      classeDe.set(id, c.id);
      aptitude.set(id, Math.min(1, Math.max(0, rng.normale(0.55, 0.2))));
      familles.set(famille.payeurId, [...(familles.get(famille.payeurId) ?? []), id]);
      inscriptions.push({ id: `ins-${id}`, eleveId: id, classeId: c.id, anneeId: ANNEE_ID, date: dateInscription, active: true });

      // Documents
      const pieces: TypeDocument[] = ['acte_naissance', 'photo'];
      if (c.cycle === 'creche' || c.cycle === 'maternelle') pieces.push('carnet_vaccination');
      for (const p of pieces) {
        const manquant = rng.proba(0.035);
        if (manquant) continue;
        const d: DocumentEleve = { id: `doc-${id}-${p}`, eleveId: id, type: p, nom: p === 'acte_naissance' ? 'Extrait d\'acte de naissance' : p === 'photo' ? 'Photo d\'identité' : 'Carnet de vaccination', dateReception: dateInscription };
        if (p === 'carnet_vaccination') {
          // Quelques carnets à renouveler : expirés ou expirant sous 30 jours.
          const r = rng.suivant();
          d.dateExpiration = r < 0.03 ? ajouterJours(AUJOURDHUI, -rng.entier(5, 40)) : r < 0.1 ? ajouterJours(AUJOURDHUI, rng.entier(3, 28)) : ajouterJours(AUJOURDHUI, rng.entier(90, 400));
        }
        documents.push(d);
      }
      if (nouveau && !documents.some((d) => d.eleveId === id && d.type === 'acte_naissance')) {
        // Dossier incomplet visible dans les listes
      }
    }
  }
  // Élève de contrôle : Aïcha Traoré, 2e année B (moyenne T1 = 14,12, SFD § 8.2).
  for (const e of eleves) if (e.nom === 'Traoré' && e.prenom === 'Aïcha') e.prenom = 'Aïssata';
  const cible = eleves.find((e) => classeDe.get(e.id) === 'cls-p2b' && e.sexe === 'F')!;
  cible.nom = 'Traoré';
  cible.prenom = 'Aïcha';
  cible.dateNaissance = '2019-03-14';
  cible.redoublant = false;
  cible.dateInscription = '2025-09-22';
  const fam = responsables.find((r) => r.id === cible.responsables[0].responsableId)!;
  fam.nom = 'Traoré';
  fam.prenom = 'Ibrahim';
  fam.lien = 'Père';
  for (const e of eleves.filter((x) => x.responsables.some((r) => r.responsableId === fam.id))) e.nom = 'Traoré';

  compteurs['matricules'] = eleves.length;
  return { eleves, responsables, inscriptions, documents, aptitude, familles, classeDe, compteurs };
}

// ------------------------------------------------------------------ Demandes d'admission (§ 5.3)
export function genererAdmissions(rng: Prng, responsables: Responsable[]): DemandeAdmission[] {
  const statuts: DemandeAdmission['statut'][] = [
    'nouveau', 'nouveau', 'en_verification', 'en_verification',
    'a_completer', 'a_completer', 'a_completer', 'a_completer', 'a_completer', 'a_completer',
    'accepte', 'accepte', 'refuse', 'abandonne',
  ];
  const niveauxDemandes = ['niv-cr2', 'niv-ma1', 'niv-ma2', 'niv-p1', 'niv-p3', 'niv-p4', 'niv-c7', 'niv-c8', 'niv-l10', 'niv-ma3', 'niv-p2', 'niv-p5', 'niv-c9', 'niv-lT'];
  return statuts.map((statut, i) => {
    const niveauId = niveauxDemandes[i];
    const niveau = NIVEAUX.find((n) => n.id === niveauId)!;
    const nomFamille = rng.choisir(NOMS);
    const sexe: 'F' | 'M' = rng.proba(0.5) ? 'F' : 'M';
    const age = (AGE_PAR_NIVEAU[niveauId] ?? 6) + (statut === 'abandonne' ? 0 : 0);
    const existant = i === 3 ? responsables[10] : undefined; // fratrie détectée par téléphone
    const piecesTypes: TypeDocument[] = ['acte_naissance', 'photo'];
    if (niveau.cycle === 'creche' || niveau.cycle === 'maternelle') piecesTypes.push('carnet_vaccination');
    if (niveau.ordre >= 2 && niveau.cycle !== 'creche' && niveau.cycle !== 'maternelle') piecesTypes.push('certificat_transfert', 'dernier_bulletin');
    const incompletes = statut === 'a_completer' || statut === 'nouveau';
    const pieces: PieceDemande[] = piecesTypes.map((t, k) => ({
      type: t,
      obligatoire: t !== 'dernier_bulletin' || true,
      recue: statut === 'a_completer' ? k === 0 : statut === 'nouveau' ? k < 1 : true,
      fichier: undefined,
    }));
    void incompletes;
    const creeLe = `2026-${i < 6 ? '11' : '10'}-${pad(rng.entier(2, 23))}T${pad(rng.entier(8, 16))}:${pad(rng.entier(0, 59))}`;
    const tel = existant?.telephone ?? `+223${rng.choisir(['6', '7'])}${pad(rng.entier(0, 9999999), 7)}`;
    return {
      id: `adm-${pad(i + 1, 3)}`,
      numero: `ADM-2027-${pad(i + 1, 3)}`,
      enfant: {
        nom: existant?.nom ?? nomFamille,
        prenom: sexe === 'F' ? rng.choisir(PRENOMS_F) : rng.choisir(PRENOMS_M),
        sexe,
        dateNaissance: `${2026 - age - 1}-${pad(rng.entier(1, 12))}-${pad(rng.entier(1, 28))}`,
        lieuNaissance: 'Bamako',
        adresse: `${rng.choisir(QUARTIERS)}, Bamako`,
      },
      niveauId,
      responsables: [
        {
          nom: existant?.nom ?? nomFamille,
          prenom: existant?.prenom ?? rng.choisir(PRENOMS_M),
          lien: 'Père',
          telephone: tel,
          whatsapp: tel,
          profession: rng.choisir(PROFESSIONS),
          principal: true,
          responsableExistantId: existant?.id,
        },
      ],
      scolariteAnterieure: niveau.ordre >= 2 ? { etablissement: rng.choisir(['École Les Étoiles', 'Complexe scolaire Horizon', 'École fondamentale Badalabougou', 'Groupe scolaire Al Amine']), derniereClasse: NIVEAUX.find((n) => n.ordre === niveau.ordre - 1 && n.cycle === niveau.cycle)?.libelle ?? '', annee: '2025-2026' } : { etablissement: '', derniereClasse: '', annee: '' },
      pieces,
      classeId: statut === 'accepte' ? DEF_CLASSES.find((c) => c.niveauId === niveauId)?.id : undefined,
      remises: [],
      statut,
      motif: statut === 'refuse' ? 'Classe complète' : statut === 'abandonne' ? 'Sans suite après 30 jours' : undefined,
      source: i % 3 === 0 ? 'en_ligne' : 'secretariat',
      etapeBrouillon: 7,
      creeLe,
      majLe: creeLe,
      historique: [{ date: creeLe, statut: 'nouveau', auteurId: 'mb-sidibe' }, ...(statut !== 'nouveau' ? [{ date: creeLe, statut, auteurId: 'mb-sidibe' }] : [])],
    } satisfies DemandeAdmission;
  });
}

export function lettreClasse(c: Classe): string {
  return c.nom;
}
