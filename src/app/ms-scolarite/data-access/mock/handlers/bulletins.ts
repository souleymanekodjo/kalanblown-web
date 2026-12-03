import { appreciationAuto, arrondir, libelleRang, mentionProposee, statsClasse } from '../../../util-calculs/calculs';
import { BulletinDto, BulletinsListeDto, DetailBulletinsClasseDto, EtapeCircuit, LigneBulletinDto, LigneBulletinsClasseDto } from '../../../util-modeles/dto';
import { MENTIONS } from '../../../util-modeles/libelles';
import { Classe, Mention } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { circuitDe, dtoPeriode, enseignantMatiere, etatSaisies, nomMembre, periodeDe } from '../service-bulletins';
import { classeDeEleve } from '../service-eleves';
import { elevesDeClasse, matieresDeClasse, resultatsClasse } from '../service-notes';

const LIBELLE_MENTION = (m?: Mention) => (m && m !== 'aucune' ? MENTIONS[m].libelle : '');

function classeBulletin(ctx: Contexte, id: string, niveau: 'consulter' | 'gerer'): Classe {
  const c = ctx.db.classes.find((x) => x.id === id);
  if (!c) throw introuvable('Classe introuvable');
  ctx.exigerSurCycle('bulletins', niveau, c.cycle);
  return c;
}

function pourcentNotes(ctx: Contexte, c: Classe, periodeId: string) {
  const etat = etatSaisies(ctx.db, c, periodeId);
  const faites = etat.filter((x) => x.statut !== 'brouillon').length;
  return { faites, total: etat.length, pourcent: etat.length ? Math.round((faites / etat.length) * 100) : 0 };
}

function assiduite(ctx: Contexte, eleveId: string, classeId: string, debut: string, fin: string) {
  const db = ctx.db;
  const ids = new Set(db.appels.filter((a) => a.classeId === classeId && a.statut === 'valide' && a.date >= debut && a.date <= fin).map((a) => a.id));
  const mes = db.presences.filter((p) => p.eleveId === eleveId && ids.has(p.appelId));
  const jours = (statut: 'justifiees' | 'non') => {
    const dates = new Set(
      mes
        .filter((p) => p.statut === 'absent' && (statut === 'justifiees' ? p.justification?.statut === 'acceptee' : p.justification?.statut !== 'acceptee'))
        .map((p) => db.appels.find((a) => a.id === p.appelId)!.date),
    );
    return dates.size;
  };
  return { justifiees: jours('justifiees'), nonJustifiees: jours('non'), retards: mes.filter((p) => p.statut === 'retard').length };
}

/** Bulletin complet d'un élève pour une période (utilisé par l'aperçu A4 et l'onglet Scolarité). */
export function bulletinEleve(ctx: Contexte, eleveId: string, periodeId: string | null): BulletinDto {
  const db = ctx.db;
  const eleve = db.eleves.find((e) => e.id === eleveId);
  if (!eleve) throw introuvable('Élève introuvable');
  const classe = classeDeEleve(db, eleveId);
  if (!classe) throw introuvable("Cet élève n'est dans aucune classe.");
  const periode = periodeDe(db, periodeId);
  const res = resultatsClasse(db, classe.id, periode.id);
  const r = res.eleves.find((x) => x.eleveId === eleveId)!;
  const moyennes = res.eleves.map((x) => x.moyenne).filter((m): m is number => m !== null);
  const circuit = circuitDe(db, classe.id, periode.id);
  const saisies = db.saisies.filter((s) => s.classeId === classe.id && s.periodeId === periode.id);
  const bul = db.bulletins.find((b) => b.eleveId === eleveId && b.periodeId === periode.id);
  const lignes: LigneBulletinDto[] = r.lignes.map((l) => {
    const moyMatiereClasse = res.eleves.map((x) => x.lignes.find((y) => y.matiereId === l.matiereId)?.moyenne).filter((m): m is number => m !== null && m !== undefined);
    return {
      matiere: db.matieres.find((m) => m.id === l.matiereId)?.nom ?? l.matiereId,
      coefficient: l.coefficient,
      moyenneClasseEleve: l.mc,
      composition: l.cp,
      moyenne: l.moyenne,
      points: l.moyenne === null ? null : arrondir(l.moyenne * l.coefficient, 2),
      moyenneClasse: moyMatiereClasse.length ? arrondir(moyMatiereClasse.reduce((s, m) => s + m, 0) / moyMatiereClasse.length, 2) : null,
      appreciation: saisies.find((s) => s.matiereId === l.matiereId)?.appreciations[eleveId] ?? '',
      etat: l.etat,
    };
  });
  const proposee = mentionProposee(r.moyenne, db.parametres.notation);
  const annee = db.annees.find((a) => a.id === classe.anneeId);
  const peutModifier = ctx.peutSurCycle('bulletins', 'gerer', classe.cycle) && (circuit?.etape ?? 1) < 5;
  return {
    periode: dtoPeriode(periode),
    anneeLibelle: annee?.libelle ?? '',
    etablissement: { nom: db.etablissement.nom, commune: db.etablissement.commune, quartier: db.etablissement.quartier, ae: db.etablissement.ae, cap: db.etablissement.cap },
    eleve: { id: eleve.id, nom: eleve.nom, prenom: eleve.prenom, matricule: eleve.matricule, dateNaissance: eleve.dateNaissance, lieuNaissance: eleve.lieuNaissance, redoublant: eleve.redoublant },
    classe: { id: classe.id, nom: classe.nom, cycle: classe.cycle, effectif: elevesDeClasse(db, classe.id).length, titulaire: nomMembre(db, classe.titulaireId) },
    lignes,
    totalCoefficients: r.totalCoefficients,
    totalPoints: r.totalPoints,
    moyenne: r.moyenne,
    rang: r.rang ? libelleRang(r.rang) : '—',
    moyenneClasse: res.moyenneClasse,
    plusForte: moyennes.length ? Math.max(...moyennes) : null,
    plusFaible: moyennes.length ? Math.min(...moyennes) : null,
    assiduite: assiduite(ctx, eleveId, classe.id, periode.debut, periode.fin),
    etape: (circuit?.etape ?? 1) as EtapeCircuit,
    dateConseil: circuit?.dateConseil,
    dateRemise: periode.remiseBulletins,
    mentionConseil: bul?.mentionConseil ?? 'aucune',
    mentionProposee: proposee,
    appreciationGenerale: bul?.appreciationGenerale || (r.moyenne !== null ? appreciationAuto(r.moyenne, db.parametres.notation) : ''),
    appreciationConseil: bul?.appreciationConseil ?? '',
    directeur: nomMembre(db, db.membres.find((m) => m.fonctionId === 'fn-direction')?.id),
    peutModifier,
    matieresBloquees: r.lignes.filter((l) => l.etat === 'bloque').map((l) => db.matieres.find((m) => m.id === l.matiereId)?.nom ?? ''),
  };
}

function detailClasse(ctx: Contexte, c: Classe, periodeId: string): DetailBulletinsClasseDto {
  const db = ctx.db;
  const periode = periodeDe(db, periodeId);
  const circuit = circuitDe(db, c.id, periode.id);
  const etape = (circuit?.etape ?? 1) as EtapeCircuit;
  const res = resultatsClasse(db, c.id, periode.id);
  const etat = etatSaisies(db, c, periode.id);
  const moyennes = res.eleves.map((e) => e.moyenne).filter((m): m is number => m !== null);
  const eleves = res.eleves
    .map((r) => ({ r, e: db.eleves.find((x) => x.id === r.eleveId)! }))
    .sort((a, b) => a.e.nom.localeCompare(b.e.nom) || a.e.prenom.localeCompare(b.e.prenom))
    .map(({ r, e }, i) => {
      const bloques = r.lignes
        .filter((l) => l.etat === 'bloque')
        .map((l) => ({ matiereId: l.matiereId, matiere: db.matieres.find((m) => m.id === l.matiereId)?.nom ?? '', raison: l.raison === 'composition_absente' ? 'composition absente' : 'composition non saisie' }));
      const bul = db.bulletins.find((b) => b.eleveId === e.id && b.periodeId === periode.id);
      return {
        eleveId: e.id,
        numero: i + 1,
        nom: `${e.nom} ${e.prenom}`,
        moyenne: r.moyenne,
        rang: r.rang ? libelleRang(r.rang) : '—',
        mention: LIBELLE_MENTION(bul?.mentionConseil ?? mentionProposee(r.moyenne, db.parametres.notation)),
        bloque: bloques.length > 0,
        bloques,
      };
    });
  const stats = statsClasse(res.eleves.map((e) => e.moyenne), db.parametres.notation.seuilPassage, 2);
  const nonValidees = etat.filter((x) => x.statut === 'brouillon');
  let blocage: string | undefined;
  if (etape === 1 && nonValidees.length) blocage = `Notes non validées : ${nonValidees.map((x) => db.matieres.find((m) => m.id === x.ligne.matiereId)?.nom).join(', ')}.`;
  if (etape === 3 && eleves.some((e) => e.bloque)) blocage = `${eleves.filter((e) => e.bloque).length} élève(s) sans moyenne (composition manquante) : une exception de la direction est nécessaire.`;
  return {
    periode: dtoPeriode(periode),
    classeId: c.id,
    classeNom: c.nom,
    cycle: c.cycle,
    titulaireNom: nomMembre(db, c.titulaireId),
    etape,
    dateConseil: circuit?.dateConseil,
    historique: (circuit?.historique ?? []).map((h) => ({ date: h.date, etape: h.etape as EtapeCircuit, auteur: nomMembre(db, h.auteurId), commentaire: h.commentaire })).reverse(),
    matieres: etat.map((x) => ({
      matiereId: x.ligne.matiereId,
      nom: db.matieres.find((m) => m.id === x.ligne.matiereId)?.nom ?? '',
      coefficient: x.ligne.coefficient,
      statut: x.statut,
      enseignant: enseignantMatiere(db, c, x.ligne.matiereId),
      saisies: 0,
      attendues: 0,
    })),
    eleves,
    moyenneClasse: res.moyenneClasse,
    plusForte: moyennes.length ? Math.max(...moyennes) : null,
    plusFaible: moyennes.length ? Math.min(...moyennes) : null,
    tauxReussite: stats.tauxReussite ?? null,
    peutAvancer: etape < 5 && ctx.peutSurCycle('bulletins', 'gerer', c.cycle),
    peutReculer: etape > 1 && ctx.peutSurCycle('bulletins', 'gerer', c.cycle),
    blocage,
  };
}

export const ROUTES_BULLETINS: Route[] = [
  {
    methode: 'GET',
    motif: '/bulletins',
    handler: (ctx): BulletinsListeDto => {
      ctx.exiger('bulletins', 'consulter');
      const db = ctx.db;
      const periode = periodeDe(db, ctx.query.get('periodeId'));
      const lignes: LigneBulletinsClasseDto[] = db.classes
        .filter((c) => ctx.cyclesVisibles.includes(c.cycle) && c.cycle !== 'creche' && c.cycle !== 'maternelle' && ctx.peutSurCycle('bulletins', 'consulter', c.cycle))
        .map((c) => {
          const p = pourcentNotes(ctx, c, periode.id);
          const res = resultatsClasse(db, c.id, periode.id);
          const circuit = circuitDe(db, c.id, periode.id);
          return {
            classeId: c.id,
            nom: c.nom,
            cycle: c.cycle,
            titulaireNom: nomMembre(db, c.titulaireId),
            effectif: res.eleves.length,
            matieresValidees: p.faites,
            matieresTotal: p.total,
            pourcentNotes: p.pourcent,
            etape: (circuit?.etape ?? 1) as EtapeCircuit,
            moyenneClasse: res.moyenneClasse,
            bulletinsPrets: res.eleves.filter((e) => e.moyenne !== null).length,
            dateConseil: circuit?.dateConseil,
          };
        });
      return { periode: dtoPeriode(periode), periodes: db.periodes.map(dtoPeriode), lignes };
    },
  },
  {
    methode: 'GET',
    motif: '/bulletins/classe/:classeId',
    handler: (ctx) => {
      const c = classeBulletin(ctx, ctx.params['classeId'], 'consulter');
      return detailClasse(ctx, c, periodeDe(ctx.db, ctx.query.get('periodeId')).id);
    },
  },
  {
    methode: 'POST',
    motif: '/bulletins/classe/:classeId/etape',
    handler: (ctx) => {
      const b = ctx.body as { periodeId: string; sens: 'avancer' | 'reculer'; commentaire?: string; dateConseil?: string };
      const c = classeBulletin(ctx, ctx.params['classeId'], 'gerer');
      const db = ctx.db;
      const periode = periodeDe(db, b.periodeId);
      let circuit = circuitDe(db, c.id, periode.id);
      if (!circuit) {
        circuit = { id: ctx.id('cir'), classeId: c.id, periodeId: periode.id, etape: 1, version: 1, exceptionsComposition: [], historique: [] };
        db.circuits.push(circuit);
      }
      const actuelle = circuit.etape;
      const d = detailClasse(ctx, c, periode.id);

      if (b.sens === 'reculer') {
        if (actuelle <= 1) throw conflit('Le circuit est déjà à la première étape.');
        if (!b.commentaire?.trim()) throw invalide('Le motif du retour en arrière est obligatoire.');
        if (actuelle >= 4) ctx.exigerPermission('bulletins.valider', 'Seule la direction peut rouvrir un bulletin validé.');
        if (actuelle === 5) {
          ctx.exigerPermission('bulletins.publier', 'Seule la direction peut corriger un bulletin publié.');
          circuit.version += 1;
          circuit.publieLe = undefined;
        }
        circuit.etape = (actuelle - 1) as EtapeCircuit;
        if (circuit.etape <= 3) for (const s of db.saisies.filter((x) => x.classeId === c.id && x.periodeId === periode.id && x.statut === 'verrouillee')) s.statut = 'validee';
      } else {
        if (actuelle >= 5) throw conflit('Les bulletins sont déjà publiés.');
        if (actuelle === 1 && d.blocage) throw conflit(d.blocage);
        if (actuelle === 3) {
          ctx.exigerPermission('bulletins.valider', 'La validation est réservée à la direction ou au directeur de cycle.');
          if (d.blocage) throw conflit(d.blocage);
          circuit.valideLe = ctx.maintenant;
          circuit.dateConseil = b.dateConseil || circuit.dateConseil || periode.conseil;
          for (const s of db.saisies.filter((x) => x.classeId === c.id && x.periodeId === periode.id)) s.statut = 'verrouillee';
        }
        if (actuelle === 4) {
          ctx.exigerPermission('bulletins.publier', 'La publication aux familles est réservée à la direction.');
          circuit.publieLe = ctx.maintenant;
          for (const eleveId of elevesDeClasse(db, c.id)) {
            const e = db.eleves.find((x) => x.id === eleveId)!;
            ctx.notifierFamille(eleveId, 'bulletin', `Le bulletin du ${periode.libelle.toLowerCase()} de ${e.prenom} est disponible dans l'application.`, { sms: false });
          }
        }
        circuit.etape = (actuelle + 1) as EtapeCircuit;
      }
      circuit.historique.push({ date: ctx.maintenant, etape: circuit.etape, auteurId: ctx.auteur.id, commentaire: b.commentaire?.trim() || undefined });
      ctx.journaliser('bulletins.etape', `${c.nom} · ${periode.libelle}`, String(actuelle), String(circuit.etape));
      return detailClasse(ctx, c, periode.id);
    },
  },
  {
    methode: 'POST',
    motif: '/bulletins/classe/:classeId/exception',
    handler: (ctx) => {
      const b = ctx.body as { periodeId: string; eleveId: string; matiereId: string; motif: string };
      const c = classeBulletin(ctx, ctx.params['classeId'], 'gerer');
      ctx.exigerPermission('bulletins.valider', "Seule la direction peut accorder une exception sur une composition manquante.");
      if (!b.motif?.trim()) throw invalide("Le motif de l'exception est obligatoire.");
      const periode = periodeDe(ctx.db, b.periodeId);
      const circuit = circuitDe(ctx.db, c.id, periode.id);
      if (!circuit) throw introuvable('Circuit introuvable');
      if (!elevesDeClasse(ctx.db, c.id).includes(b.eleveId)) throw invalide("Cet élève n'est pas dans la classe.");
      if (!circuit.exceptionsComposition.some((x) => x.eleveId === b.eleveId && x.matiereId === b.matiereId)) circuit.exceptionsComposition.push({ eleveId: b.eleveId, matiereId: b.matiereId });
      ctx.journaliser('bulletins.exception', `${c.nom} · ${b.eleveId} · ${b.matiereId}`, undefined, b.motif.trim());
      return detailClasse(ctx, c, periode.id);
    },
  },
  {
    methode: 'GET',
    motif: '/bulletins/eleve/:id',
    handler: (ctx): BulletinDto => {
      const classe = classeDeEleve(ctx.db, ctx.params['id']);
      if (classe) ctx.exigerSurCycle('eleves', 'consulter', classe.cycle);
      return bulletinEleve(ctx, ctx.params['id'], ctx.query.get('periodeId'));
    },
  },
  {
    methode: 'PUT',
    motif: '/bulletins/eleve/:id',
    handler: (ctx): BulletinDto => {
      const b = ctx.body as { periodeId: string; appreciationGenerale?: string; mentionConseil?: Mention; appreciationConseil?: string };
      const db = ctx.db;
      const classe = classeDeEleve(db, ctx.params['id']);
      if (!classe) throw introuvable("Cet élève n'est dans aucune classe.");
      ctx.exigerSurCycle('bulletins', 'gerer', classe.cycle);
      const periode = periodeDe(db, b.periodeId);
      if ((circuitDe(db, classe.id, periode.id)?.etape ?? 1) >= 5) throw refuse('Le bulletin est publié : rouvrez le circuit pour le corriger.');
      let bul = db.bulletins.find((x) => x.eleveId === ctx.params['id'] && x.periodeId === periode.id);
      if (!bul) {
        bul = { id: ctx.id('bul'), eleveId: ctx.params['id'], classeId: classe.id, periodeId: periode.id, appreciationGenerale: '' };
        db.bulletins.push(bul);
      }
      if (b.appreciationGenerale !== undefined) bul.appreciationGenerale = b.appreciationGenerale;
      if (b.mentionConseil !== undefined) {
        if (b.mentionConseil === 'blame' || b.mentionConseil === 'avertissement') ctx.exigerPermission('bulletins.valider', 'Un blâme ou un avertissement doit être prononcé par la direction.');
        bul.mentionConseil = b.mentionConseil;
      }
      if (b.appreciationConseil !== undefined) bul.appreciationConseil = b.appreciationConseil;
      return bulletinEleve(ctx, ctx.params['id'], periode.id);
    },
  },
];
