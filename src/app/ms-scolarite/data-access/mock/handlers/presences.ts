import { tauxPresence } from '../../../util-calculs/calculs';
import { AbsenceDto, AppelDto, ClasseJourDto, CreneauAppelDto, JourEleveDto, JourPresencesDto, LigneAppelDto, MarquePresence, PresenceEleveDto } from '../../../util-modeles/dto';
import { Appel, Classe, Eleve, MotifAbsence, Presence } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { introuvable, invalide } from '../erreurs';
import { Db } from '../../../util-modeles/db';
import { elevesDeClasse } from '../service-notes';
import { classeDeEleve } from '../service-eleves';

const jourSemaine = (date: string) => new Date(`${date}T12:00:00`).getDay();
const cleCreneau = (c: { cle: string; debut: string }) => (c.cle === 'matin' ? 'matin' : c.debut.replace(':', ''));
const ecartHeures = (de: string, a: string) => (new Date(a).getTime() - new Date(de).getTime()) / 3_600_000;
const nomEleve = (e: Eleve) => `${e.prenom} ${e.nom}`;

/** Créneaux d'appel d'une classe un jour donné : demi-journée (cycles 1 à 3) ou cours de l'emploi du temps (collège, lycée). */
export function creneauxDuJour(db: Db, c: Classe, date: string): CreneauAppelDto[] {
  const appels = db.appels.filter((a) => a.classeId === c.id && a.date === date && a.statut === 'valide');
  const fait = (cle: string) => appels.some((a) => a.creneau === cle);
  if (c.cycle === 'college' || c.cycle === 'lycee') {
    const jour = jourSemaine(date);
    const edt = db.creneaux.filter((x) => x.classeId === c.id && x.jour === jour).sort((a, b) => a.debut.localeCompare(b.debut));
    if (edt.length) {
      return edt.map((x) => ({ cle: x.id, debut: x.debut, fin: x.fin, libelle: db.matieres.find((m) => m.id === x.matiereId)?.nom ?? 'Cours', fait: fait(x.id) }));
    }
  }
  return [{ cle: 'matin', debut: '08:00', libelle: 'Appel du matin', fait: fait('matin') }];
}

function appelDe(db: Db, classeId: string, date: string, creneau: string): Appel | undefined {
  return db.appels.find((a) => a.classeId === classeId && a.date === date && a.creneau === creneau);
}

function classeAccessible(ctx: Contexte, id: string | null, niveau: 'consulter' | 'gerer'): Classe {
  const c = ctx.db.classes.find((x) => x.id === id);
  if (!c) throw introuvable('Classe introuvable');
  ctx.exigerSurCycle('presences', niveau, c.cycle);
  return c;
}

function dtoAppel(ctx: Contexte, c: Classe, date: string, creneauCle?: string): AppelDto {
  const db = ctx.db;
  const creneaux = creneauxDuJour(db, c, date);
  const cr = creneaux.find((x) => x.cle === creneauCle) ?? creneaux.find((x) => !x.fait) ?? creneaux[0];
  const appel = appelDe(db, c.id, date, cr.cle);
  const marques = new Map(db.presences.filter((p) => p.appelId === appel?.id).map((p) => [p.eleveId, p]));
  const edt = db.creneaux.find((x) => x.id === cr.cle);
  const ens = db.membres.find((m) => m.id === (edt?.remplacantId ?? edt?.enseignantId ?? c.titulaireId));
  const eleves = elevesDeClasse(db, c.id)
    .map((id) => db.eleves.find((e) => e.id === id)!)
    .filter(Boolean)
    .sort((a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom));
  const lignes: LigneAppelDto[] = eleves.map((e, i) => {
    const p = marques.get(e.id);
    let note: string | undefined;
    if (p?.justification) note = p.justification.statut === 'acceptee' ? `Justifiée · ${p.justification.motif}` : p.justification.statut === 'en_attente' ? 'Justificatif à examiner' : undefined;
    else if (p?.statut === 'retard' && p.heureArrivee) note = `Arrivé à ${p.heureArrivee}`;
    else if (e.sante.allergies && !/aucune/i.test(e.sante.allergies)) note = `Allergie : ${e.sante.allergies}`;
    return { eleveId: e.id, numero: i + 1, nom: e.nom, prenom: e.prenom, statut: (p?.statut === 'excuse' ? 'absent' : (p?.statut ?? 'present')) as MarquePresence, heureArrivee: p?.heureArrivee, note };
  });
  return {
    classeId: c.id,
    classeNom: c.nom,
    cycle: c.cycle,
    effectif: eleves.length,
    date,
    creneau: cr.cle,
    debut: cr.debut,
    libelle: cr.libelle + (ens ? ` · ${ens.prenom[0]}. ${ens.nom}` : ''),
    enseignant: ens ? `${ens.prenom} ${ens.nom}` : undefined,
    creneaux,
    valide: appel?.statut === 'valide',
    valideLe: appel?.valideLe,
    lignes,
    modifiable: ctx.peutSurCycle('presences', 'gerer', c.cycle),
  };
}

function dtoAbsence(db: Db, p: Presence, maintenant: string): AbsenceDto | null {
  const a = db.appels.find((x) => x.id === p.appelId);
  const e = db.eleves.find((x) => x.id === p.eleveId);
  const c = db.classes.find((x) => x.id === a?.classeId);
  if (!a || !e || !c) return null;
  const cr = db.creneaux.find((x) => x.id === a.creneau);
  return {
    presenceId: p.id,
    eleveId: e.id,
    eleveNom: nomEleve(e),
    classeNom: c.nom,
    cycle: c.cycle,
    date: a.date,
    creneau: cr ? (db.matieres.find((m) => m.id === cr.matiereId)?.nom ?? 'Cours') : 'Journée',
    statut: p.statut === 'retard' ? 'retard' : 'absent',
    heureArrivee: p.heureArrivee,
    justification: p.justification,
    ageHeures: Math.round(ecartHeures(`${a.date}T${a.debut}`, maintenant)),
  };
}


/** État des appels du jour pour les classes visibles de l'utilisateur (cycles de l'espace demandé). */
export function classesDuJour(ctx: Contexte, date: string): ClasseJourDto[] {
  const db = ctx.db;
  return db.classes
    .filter((c) => ctx.cyclesVisibles.includes(c.cycle) && ctx.peutSurCycle('presences', 'consulter', c.cycle))
    .map((c) => {
      const creneaux = creneauxDuJour(db, c, date);
      const valides = db.appels.filter((a) => a.classeId === c.id && a.date === date && a.statut === 'valide');
      const effectif = elevesDeClasse(db, c.id).length;
      const ids = new Set(valides.map((a) => a.id));
      const marques = db.presences.filter((p) => ids.has(p.appelId));
      // Premier appel de la journée : référence du jour (les suivants affinent, mais la maquette compte la journée).
      const premier = valides.sort((x, y) => x.debut.localeCompare(y.debut))[0];
      const duPremier = marques.filter((p) => p.appelId === premier?.id);
      const absents = duPremier.filter((p) => p.statut === 'absent' || p.statut === 'excuse').length;
      const retards = duPremier.filter((p) => p.statut === 'retard').length;
      const tit = db.membres.find((m) => m.id === c.titulaireId);
      const absentTitulaire = tit?.absentAujourdhui && date === ctx.aujourdhui;
      return {
        classeId: c.id,
        nom: c.nom,
        cycle: c.cycle,
        titulaireNom: tit ? `${tit.prenom} ${tit.nom}` : '—',
        remplacant: absentTitulaire ? 'Enseignant absent · remplaçant à prévenir' : undefined,
        effectif,
        presents: premier ? effectif - absents : null,
        absents,
        retards,
        fait: !!premier,
        creneaux,
      };
    });
}

export const ROUTES_PRESENCES: Route[] = [
  {
    methode: 'GET',
    motif: '/presences/jour',
    handler: (ctx): JourPresencesDto => {
      ctx.exiger('presences', 'consulter');
      const db = ctx.db;
      const date = ctx.query.get('date') ?? ctx.aujourdhui;
      const classes = classesDuJour(ctx, date);
      const faits = classes.filter((c) => c.fait);
      const attendu = date === ctx.aujourdhui ? classes.filter((c) => !c.fait && ctx.maintenant.slice(11, 16) >= '08:30') : [];
      return {
        date,
        classes,
        effectif: classes.reduce((s, c) => s + c.effectif, 0),
        presents: faits.reduce((s, c) => s + (c.presents ?? 0), 0),
        absents: faits.reduce((s, c) => s + c.absents, 0),
        retards: faits.reduce((s, c) => s + c.retards, 0),
        appelsAFaire: attendu.length,
      };
    },
  },
  {
    methode: 'GET',
    motif: '/presences/appel',
    handler: (ctx): AppelDto => {
      const c = classeAccessible(ctx, ctx.query.get('classeId'), 'consulter');
      return dtoAppel(ctx, c, ctx.query.get('date') ?? ctx.aujourdhui, ctx.query.get('creneau') ?? undefined);
    },
  },
  {
    methode: 'PUT',
    motif: '/presences/appel',
    handler: (ctx): AppelDto => {
      const b = ctx.body as { classeId: string; date: string; creneau: string; valider: boolean; lignes: { eleveId: string; statut: MarquePresence; heureArrivee?: string }[] };
      const c = classeAccessible(ctx, b.classeId, 'gerer');
      const db = ctx.db;
      if (b.date > ctx.aujourdhui) throw invalide("Impossible de faire l'appel d'un jour à venir.");
      const cr = creneauxDuJour(db, c, b.date).find((x) => x.cle === b.creneau);
      if (!cr) throw invalide("Ce créneau n'existe pas pour cette classe.");
      if (b.date === ctx.aujourdhui && cr.debut > ctx.maintenant.slice(11, 16) && c.cycle !== 'creche') throw invalide("Ce cours n'a pas encore commencé.");
      const ids = new Set(elevesDeClasse(db, c.id));
      if (b.lignes.some((l) => !ids.has(l.eleveId))) throw invalide("Un élève ne fait pas partie de cette classe.");

      const id = `ap-${c.id}-${b.date}-${cleCreneau(cr)}`;
      let appel = db.appels.find((a) => a.id === id);
      const anciennes = new Map(db.presences.filter((p) => p.appelId === id).map((p) => [p.eleveId, p]));
      if (!appel) {
        appel = { id, classeId: c.id, date: b.date, creneau: cr.cle, debut: cr.debut, matiereId: db.creneaux.find((x) => x.id === cr.cle)?.matiereId, auteurId: ctx.auteur.id, statut: 'brouillon' };
        db.appels.push(appel);
      }
      db.presences = db.presences.filter((p) => p.appelId !== id);
      const heure = ctx.maintenant.slice(11, 16);
      for (const l of b.lignes) {
        if (l.statut === 'present') continue;
        const avant = anciennes.get(l.eleveId);
        db.presences.push({
          id: `pr-${id}-${l.eleveId}`,
          appelId: id,
          eleveId: l.eleveId,
          statut: l.statut,
          heureArrivee: l.statut === 'retard' ? (l.heureArrivee || heure) : undefined,
          justification: avant?.statut === l.statut ? avant.justification : undefined,
        });
      }
      appel.auteurId = ctx.auteur.id;
      if (b.valider) {
        appel.statut = 'valide';
        appel.valideLe = ctx.maintenant;
        for (const l of b.lignes.filter((x) => x.statut !== 'present' && anciennes.get(x.eleveId)?.statut !== x.statut)) {
          const e = db.eleves.find((x) => x.id === l.eleveId)!;
          ctx.notifierFamille(
            e.id,
            l.statut === 'absent' ? 'absence' : 'retard',
            l.statut === 'absent'
              ? `${e.prenom} est absent(e) ce ${b.date.split('-').reverse().join('/')} (${c.nom}). Merci de justifier l'absence.`
              : `${e.prenom} est arrivé(e) en retard ce ${b.date.split('-').reverse().join('/')} (${c.nom}).`,
          );
        }
        ctx.journaliser('appel.valider', `${c.nom} · ${b.date} · ${cr.libelle}`, undefined, `${b.lignes.filter((x) => x.statut === 'absent').length} absents`);
      }
      return dtoAppel(ctx, c, b.date, cr.cle);
    },
  },
  {
    methode: 'GET',
    motif: '/presences/absences',
    handler: (ctx): AbsenceDto[] => {
      ctx.exiger('presences', 'consulter');
      const db = ctx.db;
      const filtre = ctx.query.get('filtre') ?? 'toutes';
      return db.presences
        .map((p) => dtoAbsence(db, p, ctx.maintenant))
        .filter((a): a is AbsenceDto => !!a && ctx.cyclesVisibles.includes(a.cycle) && ctx.peutSurCycle('presences', 'consulter', a.cycle))
        .filter((a) => {
          const j = a.justification?.statut;
          if (filtre === 'justifications') return j === 'en_attente';
          if (filtre === 'absences') return a.statut === 'absent' && !a.justification && a.ageHeures > 48;
          return !j || j === 'en_attente';
        })
        .sort((x, y) => y.date.localeCompare(x.date) || x.eleveNom.localeCompare(y.eleveNom));
    },
  },
  {
    methode: 'POST',
    motif: '/presences/:id/justification',
    handler: (ctx) => {
      const b = ctx.body as { statut: 'acceptee' | 'refusee'; motif: MotifAbsence; precision?: string };
      const p = ctx.db.presences.find((x) => x.id === ctx.params['id']);
      const appel = ctx.db.appels.find((a) => a.id === p?.appelId);
      const classe = ctx.db.classes.find((c) => c.id === appel?.classeId);
      if (!p || !classe) throw introuvable('Absence introuvable');
      ctx.exigerSurCycle('presences', 'gerer', classe.cycle);
      if (!b.motif) throw invalide('Le motif est obligatoire.');
      p.justification = {
        statut: b.statut,
        motif: b.motif,
        precision: b.precision?.trim() || undefined,
        source: p.justification?.source ?? 'secretariat',
        piece: p.justification?.piece,
        date: p.justification?.date ?? ctx.maintenant,
        traitePar: ctx.auteur.id,
      };
      ctx.journaliser('absence.justifier', p.id, undefined, `${b.statut} · ${b.motif}`);
      return dtoAbsence(ctx.db, p, ctx.maintenant);
    },
  },
  {
    methode: 'GET',
    motif: '/eleves/:id/presences',
    handler: (ctx): PresenceEleveDto => {
      const db = ctx.db;
      const eleve = db.eleves.find((e) => e.id === ctx.params['id']);
      if (!eleve) throw introuvable('Élève introuvable');
      const classe = classeDeEleve(db, eleve.id);
      if (classe) ctx.exigerSurCycle('eleves', 'consulter', classe.cycle);
      const debut = (db.annees.find((a) => a.active) ?? db.annees[0]).debut;
      const appelsClasse = db.appels.filter((a) => a.classeId === classe?.id && a.statut === 'valide' && a.date >= debut);
      const joursAppel = [...new Set(appelsClasse.map((a) => a.date))].sort();
      const ids = new Set(appelsClasse.map((a) => a.id));
      const mesPresences = db.presences.filter((p) => p.eleveId === eleve.id && ids.has(p.appelId));
      const parJour = new Map<string, Presence[]>();
      for (const p of mesPresences) {
        const d = db.appels.find((a) => a.id === p.appelId)!.date;
        parJour.set(d, [...(parJour.get(d) ?? []), p]);
      }
      const marque = (d: string): JourEleveDto['marque'] => {
        if (!joursAppel.includes(d)) return null;
        const ps = parJour.get(d) ?? [];
        if (ps.some((p) => p.statut === 'absent' && p.justification?.statut !== 'acceptee')) return 'A';
        if (ps.some((p) => p.statut === 'absent')) return 'E';
        if (ps.some((p) => p.statut === 'retard')) return 'R';
        return 'P';
      };
      const mois = ctx.query.get('mois') ?? ctx.aujourdhui.slice(0, 7);
      const calendrier: JourEleveDto[] = [];
      for (let j = 1; j <= 31; j++) {
        const d = `${mois}-${String(j).padStart(2, '0')}`;
        const w = jourSemaine(d);
        if (new Date(d).getMonth() + 1 !== Number(mois.slice(5))) break;
        if (w === 0 || w === 6) continue;
        calendrier.push({ date: d, marque: d > ctx.aujourdhui ? null : marque(d) });
      }
      const abs = mesPresences.filter((p) => p.statut === 'absent');
      const nonJustifiees = abs.filter((p) => p.justification?.statut !== 'acceptee').length;
      const justifiees = abs.length - nonJustifiees;
      const retards = mesPresences.filter((p) => p.statut === 'retard').length;
      return {
        depuis: debut,
        jours: joursAppel.length,
        presences: Math.max(0, joursAppel.length - abs.length),
        absencesJustifiees: justifiees,
        absencesNonJustifiees: nonJustifiees,
        retards,
        taux: tauxPresence(joursAppel.length, abs.length),
        calendrier,
        mois,
        justifications: mesPresences
          .map((p) => dtoAbsence(db, p, ctx.maintenant))
          .filter((a): a is AbsenceDto => !!a)
          .sort((x, y) => y.date.localeCompare(x.date)),
      };
    },
  },
];
