import { arrondir, estImpaye, statsClasse, tauxPresence } from '../../../util-calculs/calculs';
import { CycleCode } from '../../../util-modeles/cycles';
import {
  EleveAbsentDto,
  EleveSuiviDto,
  LigneEffectifDto,
  LigneFinanceRapportDto,
  LigneMoyenneDto,
  LignePresenceRapportDto,
  RapportAcademiqueDto,
  RapportEffectifsDto,
  RapportFinancesDto,
  RapportPeriodeDto,
  RapportPresenceDto,
} from '../../../util-modeles/dto';
import { MODES_PAIEMENT } from '../../../util-modeles/libelles';
import { Contexte, Route } from '../contexte';
import { dtoPeriode, periodeDe } from '../service-bulletins';
import { elevesDeClasse, resultatsClasse } from '../service-notes';
import { encaisse, net } from '../service-finances';

const SEUIL_DIFFICULTE = 8;

/** Cycles que l'utilisateur peut consulter dans les rapports, pour l'espace demandé. */
function cyclesRapport(ctx: Contexte, domaine: 'rapports' | 'finances' = 'rapports'): CycleCode[] {
  ctx.exiger('rapports', 'consulter');
  return ctx.cyclesVisibles.filter((cy) => ctx.peutSurCycle('rapports', 'consulter', cy) && ctx.peutSurCycle(domaine, 'consulter', cy));
}

function entete(ctx: Contexte, cycles: CycleCode[]): RapportPeriodeDto & { debut: string; fin: string } {
  const p = periodeDe(ctx.db, ctx.query.get('periodeId'));
  return {
    periode: dtoPeriode(p),
    periodes: ctx.db.periodes.filter((x) => x.anneeId === p.anneeId).map(dtoPeriode),
    cycles,
    peutExporter: ctx.peutSurCycle('rapports', 'gerer', ctx.perimetre[0] ?? 'primaire') || cycles.some((cy) => ctx.peutSurCycle('rapports', 'gerer', cy)),
    debut: p.debut,
    fin: p.fin,
  };
}

const sansDates = <T extends { debut: string; fin: string }>({ debut: _d, fin: _f, ...reste }: T): Omit<T, 'debut' | 'fin'> => reste;

function academique(ctx: Contexte): RapportAcademiqueDto {
  const db = ctx.db;
  const cycles = cyclesRapport(ctx);
  const h = entete(ctx, cycles);
  const seuil = db.parametres.notation.seuilPassage ?? 10;
  const lignes: LigneMoyenneDto[] = [];
  const aSuivre: EleveSuiviDto[] = [];
  const moyennes: (number | null)[] = [];
  let enDifficulte = 0;
  for (const classe of db.classes.filter((c) => cycles.includes(c.cycle))) {
    const effectif = elevesDeClasse(db, classe.id).length;
    if (classe.cycle === 'creche' || classe.cycle === 'maternelle') {
      let acquis: number | null = null;
      if (classe.cycle === 'maternelle') {
        const ids = new Set(elevesDeClasse(db, classe.id));
        const ev = db.developpement.filter((d) => ids.has(d.eleveId) && d.periodeId === h.periode.id);
        acquis = ev.length ? Math.round((ev.filter((d) => d.niveau === 'acquis').length / ev.length) * 100) : null;
      }
      lignes.push({ classeId: classe.id, classeNom: classe.nom, cycle: classe.cycle, effectif, moyenne: null, acquis, tauxReussite: null });
      continue;
    }
    const res = resultatsClasse(db, classe.id, h.periode.id);
    const st = statsClasse(res.eleves.map((e) => e.moyenne), seuil, db.parametres.notation.decimales ?? 2);
    lignes.push({ classeId: classe.id, classeNom: classe.nom, cycle: classe.cycle, effectif, moyenne: st.moyenne, acquis: null, tauxReussite: st.tauxReussite });
    for (const e of res.eleves) {
      if (e.moyenne === null) continue;
      moyennes.push(e.moyenne);
      const faibles = e.lignes.filter((l) => l.moyenne !== null && l.moyenne < SEUIL_DIFFICULTE).length;
      if (e.moyenne < SEUIL_DIFFICULTE || faibles >= 2) {
        enDifficulte++;
        const el = db.eleves.find((x) => x.id === e.eleveId)!;
        aSuivre.push({ eleveId: el.id, eleveNom: `${el.prenom} ${el.nom}`, classeNom: classe.nom, cycle: classe.cycle, moyenne: e.moyenne, matieresFaibles: faibles });
      }
    }
  }
  const global = statsClasse(moyennes, seuil, db.parametres.notation.decimales ?? 2);
  lignes.sort((a, b) => (b.moyenne ?? -1) - (a.moyenne ?? -1) || a.classeNom.localeCompare(b.classeNom));
  aSuivre.sort((a, b) => (a.moyenne ?? 99) - (b.moyenne ?? 99) || a.eleveNom.localeCompare(b.eleveNom));
  return { ...sansDates(h), tauxReussite: global.tauxReussite, moyenneEtablissement: global.moyenne, enDifficulte, lignes, aSuivre, seuilReussite: seuil };
}

function presence(ctx: Contexte): RapportPresenceDto {
  const db = ctx.db;
  const cycles = cyclesRapport(ctx);
  const h = entete(ctx, cycles);
  const fin = h.fin < ctx.aujourdhui ? h.fin : ctx.aujourdhui;
  const lignes: LignePresenceRapportDto[] = [];
  const parEleve = new Map<string, EleveAbsentDto>();
  let totalAbs = 0, totalNJ = 0, totalRet = 0, appels = 0, absJours = 0;
  for (const classe of db.classes.filter((c) => cycles.includes(c.cycle))) {
    const effectif = elevesDeClasse(db, classe.id).length;
    const aps = db.appels.filter((a) => a.classeId === classe.id && a.statut === 'valide' && a.date >= h.debut && a.date <= fin);
    const jours = new Set(aps.map((a) => a.date));
    const idsAppel = new Map(aps.map((a) => [a.id, a.date]));
    const absJoursClasse = new Set<string>();
    let abs = 0, nj = 0, ret = 0;
    for (const p of db.presences) {
      const date = idsAppel.get(p.appelId);
      if (!date) continue;
      const el = db.eleves.find((e) => e.id === p.eleveId);
      if (!el) continue;
      const fiche = parEleve.get(el.id) ?? { eleveId: el.id, eleveNom: `${el.prenom} ${el.nom}`, classeNom: classe.nom, cycle: classe.cycle, absences: 0, nonJustifiees: 0, retards: 0 };
      if (p.statut === 'absent') {
        const cle = `${el.id}|${date}`;
        if (!absJoursClasse.has(cle)) {
          absJoursClasse.add(cle);
          abs++;
          fiche.absences++;
          if (p.justification?.statut !== 'acceptee') { nj++; fiche.nonJustifiees++; }
        }
      } else if (p.statut === 'retard') { ret++; fiche.retards++; }
      parEleve.set(el.id, fiche);
    }
    const t = tauxPresence(jours.size * effectif, abs);
    lignes.push({ classeId: classe.id, classeNom: classe.nom, cycle: classe.cycle, effectif, jours: jours.size, absences: abs, nonJustifiees: nj, retards: ret, taux: t === null ? null : arrondir(t, 1) });
    totalAbs += abs; totalNJ += nj; totalRet += ret; appels += jours.size * effectif; absJours += abs;
  }
  lignes.sort((a, b) => (a.taux ?? 101) - (b.taux ?? 101) || a.classeNom.localeCompare(b.classeNom));
  const t = tauxPresence(appels, absJours);
  const eleves = [...parEleve.values()].filter((e) => e.absences > 0).sort((a, b) => b.nonJustifiees - a.nonJustifiees || b.absences - a.absences || a.eleveNom.localeCompare(b.eleveNom)).slice(0, 15);
  return { ...sansDates(h), tauxGlobal: t === null ? null : arrondir(t, 1), absences: totalAbs, nonJustifiees: totalNJ, retards: totalRet, lignes, eleves };
}

function finances(ctx: Contexte): RapportFinancesDto {
  const db = ctx.db;
  const cycles = cyclesRapport(ctx, 'finances');
  const h = entete(ctx, cycles);
  const aujourdhui = ctx.aujourdhui;
  const joursImpaye = db.parametres.finances.joursImpaye;
  const classeParEleve = new Map<string, CycleCode>();
  for (const i of db.inscriptions.filter((x) => x.active)) {
    const c = db.classes.find((x) => x.id === i.classeId);
    if (c) classeParEleve.set(i.eleveId, c.cycle);
  }
  const parCycle = new Map<CycleCode, LigneFinanceRapportDto>();
  for (const cy of cycles) parCycle.set(cy, { cycle: cy, eleves: 0, attendu: 0, encaisse: 0, reste: 0, echu: 0, taux: null });
  const vus = new Map<CycleCode, Set<string>>();
  for (const l of db.echeancier) {
    const cy = classeParEleve.get(l.eleveId);
    const ligne = cy ? parCycle.get(cy) : undefined;
    if (!cy || !ligne) continue;
    if (!vus.has(cy)) vus.set(cy, new Set());
    vus.get(cy)!.add(l.eleveId);
    ligne.attendu += net(l);
    ligne.encaisse += l.paye;
    ligne.reste += Math.max(0, net(l) - l.paye);
    if (estImpaye({ montant: l.montant, remise: l.remise, paye: l.paye, echeance: l.echeance }, aujourdhui, joursImpaye)) ligne.echu += Math.max(0, net(l) - l.paye);
  }
  const lignes = [...parCycle.values()].map((l) => ({ ...l, eleves: vus.get(l.cycle)?.size ?? 0, taux: l.attendu ? Math.round((l.encaisse / l.attendu) * 1000) / 10 : null }));
  const attendu = lignes.reduce((s, l) => s + l.attendu, 0);
  const enc = lignes.reduce((s, l) => s + l.encaisse, 0);
  const idsVisibles = new Set([...classeParEleve].filter(([, cy]) => cycles.includes(cy)).map(([id]) => id));
  const modes = new Map<string, { nombre: number; montant: number }>();
  for (const p of db.paiements.filter((x) => encaisse(x) && x.dateHeure.slice(0, 10) >= h.debut && x.dateHeure.slice(0, 10) <= h.fin && x.eleveIds.some((id) => idsVisibles.has(id)))) {
    const m = modes.get(p.mode) ?? { nombre: 0, montant: 0 };
    m.nombre++;
    m.montant += p.montant;
    modes.set(p.mode, m);
  }
  return {
    ...sansDates(h),
    attendu,
    encaisse: enc,
    taux: attendu ? Math.round((enc / attendu) * 1000) / 10 : null,
    echu: lignes.reduce((s, l) => s + l.echu, 0),
    parCycle: lignes,
    parMode: [...modes].map(([mode, v]) => ({ mode, libelle: MODES_PAIEMENT[mode as keyof typeof MODES_PAIEMENT] ?? mode, ...v })).sort((a, b) => b.montant - a.montant),
  };
}

function effectifs(ctx: Contexte): RapportEffectifsDto {
  const db = ctx.db;
  const cycles = cyclesRapport(ctx);
  const h = entete(ctx, cycles);
  const annee = db.annees.find((a) => a.active) ?? db.annees[0];
  const lignes: LigneEffectifDto[] = db.classes
    .filter((c) => cycles.includes(c.cycle))
    .map((c) => {
      const ids = elevesDeClasse(db, c.id);
      const eleves = ids.map((id) => db.eleves.find((e) => e.id === id)!).filter(Boolean);
      return {
        classeId: c.id,
        classeNom: c.nom,
        cycle: c.cycle,
        effectif: eleves.length,
        filles: eleves.filter((e) => e.sexe === 'F').length,
        garcons: eleves.filter((e) => e.sexe === 'M').length,
        capacite: c.capacite,
        remplissage: c.capacite ? Math.round((eleves.length / c.capacite) * 100) : 0,
        nouveaux: eleves.filter((e) => e.dateInscription >= annee.debut).length,
      };
    });
  return {
    ...sansDates(h),
    eleves: lignes.reduce((s, l) => s + l.effectif, 0),
    filles: lignes.reduce((s, l) => s + l.filles, 0),
    garcons: lignes.reduce((s, l) => s + l.garcons, 0),
    nouveaux: lignes.reduce((s, l) => s + l.nouveaux, 0),
    placesLibres: lignes.reduce((s, l) => s + Math.max(0, l.capacite - l.effectif), 0),
    lignes,
  };
}

export const ROUTES_RAPPORTS: Route[] = [
  { methode: 'GET', motif: '/rapports/academique', handler: academique },
  { methode: 'GET', motif: '/rapports/presence', handler: presence },
  { methode: 'GET', motif: '/rapports/finances', handler: finances },
  { methode: 'GET', motif: '/rapports/effectifs', handler: effectifs },
];
