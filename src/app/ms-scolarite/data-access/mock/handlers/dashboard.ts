import { estImpaye, resteAPayerLigne } from '../../../util-calculs/calculs';
import { droitEspace, niveauAuMoins } from '../../../util-acces/acces';
import { DashboardDto, LigneClasseDashDto, LigneCycleDashDto } from '../../../util-modeles/dto';
import { CycleCode } from '../../../util-modeles/cycles';
import { Contexte, Route } from '../contexte';
import { ORDRE_PRIORITE } from '../taches';
import { elevesDeClasse } from '../service-notes';
import { tachesVisibles } from './notifications';
import { classesDuJour } from './presences';

const CYCLES: CycleCode[] = ['creche', 'maternelle', 'primaire', 'college', 'lycee'];

function ilYa(db: string, maintenant: string): string {
  const min = Math.max(0, Math.round((new Date(maintenant).getTime() - new Date(db).getTime()) / 60000));
  if (min < 60) return `il y a ${min} min`;
  if (min < 24 * 60) return db.slice(0, 10) === maintenant.slice(0, 10) ? db.slice(11, 16) : `il y a ${Math.round(min / 60)} h`;
  return min < 48 * 60 ? 'hier' : db.slice(8, 10) + '/' + db.slice(5, 7);
}

function blocsPrescolaires(ctx: Contexte, classes: LigneClasseDashDto[]): Pick<DashboardDto, 'journalCreche' | 'carnets'> {
  const db = ctx.db;
  const cycle = ctx.espace;
  if ((cycle !== 'creche' && cycle !== 'maternelle') || !ctx.peutSurCycle('pedagogie', 'consulter', cycle)) return {};
  const ids = classes.filter((c) => c.cycle === cycle).flatMap((c) => elevesDeClasse(db, c.classeId));
  const inscrits = new Set(ids);
  const auj = ctx.aujourdhui;
  const periode = db.periodes.find((p) => p.debut <= auj && auj <= p.fin) ?? db.periodes[0];
  const domaines = db.parametres.domainesDeveloppement;
  const notes = db.developpement.filter((d) => d.periodeId === periode.id && inscrits.has(d.eleveId));
  const carnets = {
    periode: periode.libelle,
    complets: ids.filter((id) => domaines.every((dom) => notes.some((n) => n.eleveId === id && n.domaine === dom))).length,
    attendus: ids.length,
    aRenforcer: notes.filter((n) => n.niveau === 'a_renforcer').length,
  };
  if (cycle !== 'creche') return { carnets };
  const evts = db.evenementsCreche.filter((e) => e.date === auj && inscrits.has(e.eleveId));
  const arrives = new Set(evts.filter((e) => e.type === 'arrivee').map((e) => e.eleveId));
  const endormi = (id: string) => {
    const dernier = (t: string) => evts.filter((e) => e.eleveId === id && e.type === t).map((e) => e.heure).sort().at(-1);
    const debut = dernier('sieste_debut');
    return !!debut && (dernier('sieste_fin') ?? '') < debut;
  };
  const absents = new Set(db.presences.filter((p) => p.statut === 'absent' && db.appels.some((a) => a.id === p.appelId && a.date === auj)).map((p) => p.eleveId));
  return {
    carnets,
    journalCreche: {
      arrives: arrives.size,
      repas: evts.filter((e) => e.type === 'repas').length,
      siestes: ids.filter(endormi).length,
      changes: evts.filter((e) => e.type === 'change').length,
      sansArrivee: ids.filter((id) => !arrives.has(id) && !absents.has(id)).map((id) => db.eleves.find((e) => e.id === id)!.prenom),
    },
  };
}

export const ROUTES_DASHBOARD: Route[] = [
  {
    methode: 'GET',
    motif: '/dashboard',
    handler: (ctx: Contexte): DashboardDto => {
      const db = ctx.db;
      const auj = ctx.aujourdhui;
      const cycles = ctx.cyclesVisibles;
      const classesJour = classesDuJour(ctx, auj);
      const presencesVisibles = cycles.some((cy) => ctx.peutSurCycle('presences', 'consulter', cy));
      const effectif = db.classes.filter((c) => cycles.includes(c.cycle)).reduce((s, c) => s + elevesDeClasse(db, c.id).length, 0);
      const absents = classesJour.reduce((s, c) => s + c.absents, 0);
      // Une classe dont l'appel n'est pas encore fait est présumée présente (la maquette compte 441 présents sur 486).
      const presents = effectif - absents;
      const aFaire = classesJour.filter((c) => !c.fait && c.creneaux.some((x) => x.debut <= '08:30') && ctx.maintenant.slice(11, 16) >= '08:30');

      // Bulletins : circuit par classe.
      const circuitDe = new Map(db.circuits.map((c) => [c.classeId, c]));
      const classes: LigneClasseDashDto[] = (presencesVisibles ? classesJour : db.classes.filter((c) => cycles.includes(c.cycle)).map((c) => ({ classeId: c.id, nom: c.nom, cycle: c.cycle, titulaireNom: '—', remplacant: undefined, effectif: elevesDeClasse(db, c.id).length, presents: null, absents: 0, retards: 0, fait: false, creneaux: [] }))).map((c) => ({
        classeId: c.classeId,
        nom: c.nom,
        cycle: c.cycle,
        titulaireNom: c.titulaireNom,
        remplacant: c.remplacant,
        effectif: c.effectif,
        presents: c.fait ? c.presents : null,
        taux: c.fait && c.effectif ? ((c.presents ?? 0) / c.effectif) * 100 : null,
        appelFait: c.fait,
        etapeBulletin: circuitDe.get(c.classeId)?.etape,
      }));

      const lignesCycles: LigneCycleDashDto[] = cycles.map((cy) => {
        const cl = classes.filter((c) => c.cycle === cy);
        const eff = cl.reduce((s, c) => s + c.effectif, 0);
        const abs = classesJour.filter((c) => c.cycle === cy).reduce((s, c) => s + c.absents, 0);
        return { cycle: cy, classes: cl.length, eleves: eff, presents: eff - abs, taux: eff ? ((eff - abs) / eff) * 100 : null };
      });

      // Avancement de la saisie des notes (matières validées ou verrouillées / total) par cycle.
      const parCycle = (cy: CycleCode) => db.classes.filter((c) => c.cycle === cy).map((c) => c.id);
      const bulletins = cycles
        .filter((cy) => cy !== 'creche' && cy !== 'maternelle')
        .map((cy) => {
          const ids = new Set(parCycle(cy));
          const saisies = db.saisies.filter((s) => ids.has(s.classeId));
          const faites = saisies.filter((s) => s.statut !== 'brouillon').length;
          const etapes = db.circuits.filter((c) => ids.has(c.classeId)).map((c) => c.etape);
          return { cycle: cy, pourcentNotes: saisies.length ? Math.round((faites / saisies.length) * 100) : 0, etape: (etapes.length ? Math.min(...etapes) : 1) as 1 | 2 | 3 | 4 | 5 };
        });
      const toutesSaisies = db.saisies.filter((s) => cycles.includes(db.classes.find((c) => c.id === s.classeId)?.cycle as CycleCode));
      const pourcentNotes = toutesSaisies.length ? Math.round((toutesSaisies.filter((s) => s.statut !== 'brouillon').length / toutesSaisies.length) * 100) : 0;
      const periode = db.periodes.find((p) => p.debut <= auj && auj <= p.fin) ?? db.periodes[0];

      // Finances : visibles seulement avec un droit de consultation.
      let finances: DashboardDto['finances'];
      const droitFin = ctx.espace === 'global' ? cycles.some((cy) => ctx.peutSurCycle('finances', 'consulter', cy)) : niveauAuMoins(droitEspace(ctx.acces, 'finances', ctx.espace), 'consulter');
      if (droitFin) {
        const eleveCycle = new Map<string, CycleCode>();
        for (const i of db.inscriptions.filter((x) => x.active)) {
          const cl = db.classes.find((c) => c.id === i.classeId);
          if (cl) eleveCycle.set(i.eleveId, cl.cycle);
        }
        const dansPerimetre = (eleveId: string) => cycles.includes(eleveCycle.get(eleveId) as CycleCode);
        const mois = auj.slice(0, 7);
        const encaisseMois = db.paiements
          .filter((p) => (p.statut === 'valide' || p.statut === 'partiel') && p.dateHeure.slice(0, 7) === mois && p.eleveIds.some(dansPerimetre))
          .reduce((s, p) => s + p.montant, 0);
        // Montant attendu = encaissé du mois + reste dû sur les échéances échues à la fin du mois.
        const finMois = `${mois}-31`;
        const resteEchu = db.echeancier.filter((l) => dansPerimetre(l.eleveId) && l.echeance <= finMois).reduce((s, l) => s + resteAPayerLigne(l), 0);
        const attenduMois = encaisseMois + resteEchu;
        const impayees = db.echeancier.filter((l) => dansPerimetre(l.eleveId) && estImpaye(l, auj, db.parametres.finances.joursImpaye));
        const familles = new Set<string>();
        const enRetard = new Set<string>();
        for (const l of impayees) {
          const e = db.eleves.find((x) => x.id === l.eleveId);
          const payeur = e?.responsables.find((r) => r.payeur)?.responsableId ?? e?.responsables[0]?.responsableId ?? l.eleveId;
          familles.add(payeur);
          if (-((new Date(l.echeance).getTime() - new Date(auj).getTime()) / 86_400_000) > 30) enRetard.add(payeur);
        }
        finances = {
          encaisseMois,
          attenduMois,
          impayes: impayees.reduce((s, l) => s + resteAPayerLigne(l), 0),
          famillesImpayes: familles.size,
          famillesRetard: enRetard.size,
        };
      }

      const taches = tachesVisibles(ctx).filter((t) => t.statut === 'ouverte' && (ctx.espace === 'global' || !t.cycle || t.cycle === ctx.espace));
      taches.sort((a, b) => ORDRE_PRIORITE[a.priorite] - ORDRE_PRIORITE[b.priorite] || (a.echeance ?? '9').localeCompare(b.echeance ?? '9'));

      const aJustifier = db.presences.filter((p) => {
        const a = db.appels.find((x) => x.id === p.appelId);
        const cl = db.classes.find((c) => c.id === a?.classeId);
        return !!a && !!cl && cycles.includes(cl.cycle) && !p.justification && (p.statut === 'absent' || p.statut === 'retard');
      });

      const noms = (id: string) => {
        const m = db.membres.find((x) => x.id === id);
        return m ? `${m.prenom} ${m.nom}` : id === 'systeme' ? 'Automatique' : 'Un membre';
      };
      const activites = [...db.audit]
        .filter((a) => !/^(connexion|auth|deconnexion)/i.test(a.action))
        .sort((a, b) => b.dateHeure.localeCompare(a.dateHeure))
        .slice(0, 4)
        .map((a) => ({ titre: (a.action.charAt(0).toUpperCase() + a.action.slice(1)).replace(/\./g, ' · '), detail: `${a.objet} · ${noms(a.membreId)}`, quand: ilYa(a.dateHeure, ctx.maintenant) }));

      const echeances = db.evenements
        .filter((e) => e.debut.slice(0, 10) >= auj && (!e.cycles.length || e.cycles.some((c) => cycles.includes(c))))
        .sort((a, b) => a.debut.localeCompare(b.debut))
        .slice(0, 4)
        .map((e) => ({ date: e.debut.slice(0, 10), titre: e.titre }));

      return {
        ...blocsPrescolaires(ctx, classes),
        espace: ctx.espace,
        date: auj,
        eleves: effectif,
        presencesVisibles,
        presents,
        absents,
        appelsAFaire: aFaire.length,
        appelsAFaireNoms: aFaire.map((c) => c.nom),
        finances,
        notes: { pourcent: pourcentNotes, cloture: periode?.clotureNotes ?? '' },
        bulletinsAValider: taches.filter((t) => t.type === 'bulletin_a_valider').map((t) => t.titre.replace('Valider les bulletins · ', '')),
        cycles: lignesCycles,
        classes,
        bulletins,
        taches: taches.slice(0, 5),
        tachesTotal: taches.length,
        activites,
        echeances,
        absencesAJustifier: aJustifier.filter((p) => p.statut === 'absent').length,
        retardsAJustifier: aJustifier.filter((p) => p.statut === 'retard').length,
      };
    },
  },
];
