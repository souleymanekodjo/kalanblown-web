import { remiseFratrie } from '../../util-calculs/calculs';
import { Db } from '../../util-modeles/db';
import { Classe, DemandeAdmission, DocumentEleve, Eleve, LigneEcheancier, Responsable } from '../../util-modeles/modeles';
import { TYPES_DOCUMENT } from '../../util-modeles/libelles';
import { Contexte, dateDe } from './contexte';

export const normaliserTel = (t: string) => t.replace(/[^\d+]/g, '').replace(/^\+?223/, '+223');

export function prefixeMatricule(cycle: Classe['cycle']): string {
  return cycle === 'creche' ? 'CR' : cycle === 'maternelle' ? 'MA' : 'LB';
}

export function prochainMatricule(db: Db, cycle: Classe['cycle'], annee: string): string {
  const prefixe = `${prefixeMatricule(cycle)}-${annee}-`;
  const max = db.eleves.reduce((m, e) => (e.matricule.startsWith(prefixe) ? Math.max(m, Number(e.matricule.slice(prefixe.length))) : m), 0);
  return `${prefixe}${String(max + 1).padStart(4, '0')}`;
}

/** Élèves déjà inscrits partageant un responsable (même numéro de téléphone) avec la demande : fratrie (RG-FIN-03). */
export function fratrieDeDemande(db: Db, d: DemandeAdmission): Eleve[] {
  const tels = new Set(d.responsables.map((r) => normaliserTel(r.telephone)));
  const ids = new Set(db.responsables.filter((r) => tels.has(normaliserTel(r.telephone))).map((r) => r.id));
  return db.eleves.filter((e) => e.etat === 'actif' && e.responsables.some((l) => ids.has(l.responsableId)));
}

/** Frais prévisionnels de l'élève dans le niveau demandé, avec remises (fratrie + remises de la demande). */
export function fraisPrevisionnels(db: Db, d: DemandeAdmission, cycle: Classe['cycle'], dateInscription: string) {
  const rangFratrie = fratrieDeDemande(db, d).length + 1;
  const res: { frais: (typeof db.frais)[number]; echeance: { libelle: string; date: string }; montant: number; remise: number; motif?: string }[] = [];
  for (const f of db.frais) {
    if (f.cycle !== cycle || !f.niveauIds.includes(d.niveauId) || f.optionnel) continue;
    for (const ech of f.echeances) {
      let remise = 0;
      let motif: string | undefined;
      if (f.type === 'scolarite') {
        remise += remiseFratrie(f.montant, rangFratrie, db.parametres.finances.remiseFratrieTaux);
        if (remise) motif = 'Remise fratrie';
        for (const r of d.remises) {
          if (r.type === 'fratrie') continue;
          remise += Math.round((f.montant * r.taux) / 100);
          motif = motif ? `${motif}, ${r.type}` : r.type;
        }
      }
      res.push({ frais: f, echeance: dateInscription > ech.date ? { ...ech, date: dateInscription } : ech, montant: f.montant, remise: Math.min(remise, f.montant), motif });
    }
  }
  return res;
}

/** Transforme une demande acceptée en élève inscrit : fiche, responsables, documents, inscription, échéancier (SFD § 5.3.3). */
export function inscrireDepuisDemande(ctx: Contexte, d: DemandeAdmission, classe: Classe): Eleve {
  const db = ctx.db;
  const aujourdhui = dateDe(ctx.maintenant);
  const annee = aujourdhui.slice(0, 4);

  const liens: Eleve['responsables'] = [];
  const nouveaux: Responsable[] = [];
  d.responsables.forEach((rd, i) => {
    const tel = normaliserTel(rd.telephone);
    let r = (rd.responsableExistantId && db.responsables.find((x) => x.id === rd.responsableExistantId)) || db.responsables.find((x) => normaliserTel(x.telephone) === tel);
    if (!r) {
      r = {
        id: ctx.id('resp'),
        nom: rd.nom,
        prenom: rd.prenom,
        lien: rd.lien,
        telephone: tel,
        whatsapp: rd.whatsapp ? normaliserTel(rd.whatsapp) : undefined,
        email: rd.email,
        profession: rd.profession,
        canaux: rd.whatsapp ? ['whatsapp', 'sms'] : ['sms'],
        aApplication: false,
      };
      db.responsables.push(r);
      nouveaux.push(r);
    }
    liens.push({ responsableId: r.id, principal: rd.principal || i === 0, payeur: rd.principal || i === 0 });
  });
  if (!liens.some((l) => l.principal)) liens[0].principal = true;
  if (!liens.some((l) => l.payeur)) liens[0].payeur = true;

  const eleve: Eleve = {
    id: ctx.id('el'),
    matricule: prochainMatricule(db, classe.cycle, annee),
    nom: d.enfant.nom,
    prenom: d.enfant.prenom,
    sexe: d.enfant.sexe,
    dateNaissance: d.enfant.dateNaissance,
    lieuNaissance: d.enfant.lieuNaissance,
    adresse: d.enfant.adresse,
    responsables: liens,
    personnesAutorisees: [],
    sante: { allergies: '', traitements: '', remarques: '', urgenceNom: `${d.responsables[0].prenom} ${d.responsables[0].nom}`, urgenceTelephone: normaliserTel(d.responsables[0].telephone) },
    etat: 'actif',
    dateInscription: aujourdhui,
    redoublant: false,
    consentementPhotos: false,
  };
  db.eleves.push(eleve);

  for (const p of d.pieces.filter((x) => x.recue)) {
    const doc: DocumentEleve = { id: ctx.id('doc'), eleveId: eleve.id, type: p.type, nom: TYPES_DOCUMENT[p.type] ?? p.type, dateReception: aujourdhui, fichier: p.fichier };
    db.documents.push(doc);
  }
  db.inscriptions.push({ id: ctx.id('ins'), eleveId: eleve.id, classeId: classe.id, anneeId: classe.anneeId, date: aujourdhui, active: true });

  const lignes = fraisPrevisionnels(db, d, classe.cycle, aujourdhui);
  lignes.forEach((l, i) => {
    const ligne: LigneEcheancier = {
      id: ctx.id('ech'),
      eleveId: eleve.id,
      fraisId: l.frais.id,
      libelle: l.frais.periodicite === 'unique' ? l.frais.libelle : `${l.frais.libelle} · ${l.echeance.libelle}`,
      type: l.frais.type,
      montant: l.montant,
      remise: l.remise,
      motifRemise: l.motif,
      echeance: l.echeance.date,
      paye: 0,
    };
    void i;
    db.echeancier.push(ligne);
  });
  return eleve;
}
