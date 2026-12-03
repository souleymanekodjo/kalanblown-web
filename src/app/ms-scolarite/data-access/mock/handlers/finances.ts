import {
  CaisseDto,
  EcheancierEleveDto,
  FinanceResumeDto,
  FraisDto,
  ImpayeDto,
  LigneEcheancierDto,
  PaiementLigneDto,
  RecuDto,
  VirementDto,
} from '../../../util-modeles/dto';
import { ModePaiement, Paiement } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { nomMembre } from '../service-bulletins';
import { appliquer, classeDe, encaisse, expirerEnCours, joursEntre, lignesEleve, motifPaiement, net, payeurPrincipal, repartir, reste, statutLigne } from '../service-finances';

const MODES: ModePaiement[] = ['especes', 'orange_money', 'moov_money', 'virement', 'cheque'];
const pad = (n: number, l = 4) => String(n).padStart(l, '0');

function cyclesOk(ctx: Contexte, eleveId: string, niveau: 'consulter' | 'gerer'): boolean {
  const c = classeDe(ctx.db, eleveId);
  return !c || ctx.peutSurCycle('finances', niveau, c.cycle);
}

function visible(ctx: Contexte, eleveId: string): boolean {
  const c = classeDe(ctx.db, eleveId);
  return !c || ctx.cyclesVisibles.includes(c.cycle);
}

function dtoPaiement(ctx: Contexte, p: Paiement): PaiementLigneDto {
  const db = ctx.db;
  const e = db.eleves.find((x) => x.id === p.eleveIds[0]);
  const c = e ? classeDe(db, e.id) : undefined;
  return {
    id: p.id,
    reference: p.reference,
    dateHeure: p.dateHeure,
    eleveNom: p.eleveIds.length ? p.eleveIds.map((id) => { const x = db.eleves.find((y) => y.id === id); return x ? `${x.prenom} ${x.nom}` : id; }).join(', ') : '—',
    classeNom: c?.nom ?? '',
    cycle: c?.cycle ?? null,
    payeur: p.payeur,
    motif: motifPaiement(db, p),
    mode: p.mode,
    encaissePar: p.mode === 'orange_money' || p.mode === 'moov_money' ? 'En ligne' : p.encaisseParId ? nomMembre(db, p.encaisseParId) : '—',
    montant: p.montant,
    statut: p.statut,
  };
}

function paiementsVisibles(ctx: Contexte): Paiement[] {
  return ctx.db.paiements.filter((p) => !p.eleveIds.length || p.eleveIds.some((id) => visible(ctx, id)));
}

function impayes(ctx: Contexte): ImpayeDto[] {
  const db = ctx.db;
  const auj = ctx.aujourdhui;
  const res: ImpayeDto[] = [];
  for (const e of db.eleves) {
    if (!visible(ctx, e.id)) continue;
    const dus = lignesEleve(db, e.id).filter((l) => l.echeance <= auj && reste(l) > 0);
    if (!dus.length) continue;
    const c = classeDe(db, e.id);
    const p = payeurPrincipal(db, e);
    const derniere = db.relances.filter((r) => r.responsableId === p?.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    res.push({
      eleveId: e.id,
      eleveNom: `${e.prenom} ${e.nom}`,
      classeNom: c?.nom ?? '—',
      cycle: c?.cycle ?? null,
      payeur: p ? `${p.prenom} ${p.nom}` : '—',
      telephone: p?.telephone ?? '',
      reste: dus.reduce((s, l) => s + reste(l), 0),
      plusAncienne: dus[0].echeance,
      joursRetard: Math.max(0, joursEntre(dus[0].echeance, auj)),
      nbLignes: dus.length,
      derniereRelance: derniere?.date,
    });
  }
  return res.sort((a, b) => b.joursRetard - a.joursRetard || b.reste - a.reste);
}

function resume(ctx: Contexte): FinanceResumeDto {
  const auj = ctx.aujourdhui;
  const mois = auj.slice(0, 7);
  const valides = paiementsVisibles(ctx).filter(encaisse);
  const jour = valides.filter((p) => p.dateHeure.startsWith(auj));
  const duMois = valides.filter((p) => p.dateHeure.startsWith(mois));
  const imp = impayes(ctx);
  const encMois = duMois.reduce((s, p) => s + p.montant, 0);
  const resteEchu = imp.reduce((s, i) => s + i.reste, 0);
  const vir = paiementsVisibles(ctx).filter((p) => p.statut === 'a_rapprocher');
  return {
    mois,
    encaisseAujourdhui: { montant: jour.reduce((s, p) => s + p.montant, 0), nombre: jour.length },
    encaisseMois: { montant: encMois, pourcent: encMois + resteEchu ? Math.round((encMois / (encMois + resteEchu)) * 1000) / 10 : 0 },
    impayes: { montant: resteEchu, familles: new Set(imp.map((i) => i.payeur)).size, enRetard: imp.filter((i) => i.joursRetard > ctx.db.parametres.finances.joursImpaye).length },
    aRapprocher: { nombre: vir.length, montant: vir.reduce((s, p) => s + p.montant, 0) },
  };
}

function echeancierEleve(ctx: Contexte, eleveId: string): EcheancierEleveDto {
  const db = ctx.db;
  const e = db.eleves.find((x) => x.id === eleveId);
  if (!e) throw introuvable('Élève introuvable');
  const c = classeDe(db, eleveId);
  if (c) ctx.exigerSurCycle('finances', 'consulter', c.cycle);
  const auj = ctx.aujourdhui;
  const lignes: LigneEcheancierDto[] = lignesEleve(db, eleveId).map((l) => ({ id: l.id, libelle: l.libelle, type: l.type, echeance: l.echeance, montant: l.montant, remise: l.remise, motifRemise: l.motifRemise, paye: l.paye, reste: reste(l), statut: statutLigne(l, auj) }));
  const total = lignes.reduce((s, l) => s + l.montant - l.remise, 0);
  const paye = lignes.reduce((s, l) => s + Math.min(l.paye, l.montant - l.remise), 0);
  const prochaine = lignes.filter((l) => l.reste > 0 && l.echeance >= auj).sort((a, b) => a.echeance.localeCompare(b.echeance))[0];
  const ids = new Set(lignes.map((l) => l.id));
  return {
    eleveId,
    eleveNom: `${e.prenom} ${e.nom}`,
    matricule: e.matricule,
    classeNom: c?.nom ?? '—',
    cycle: c?.cycle ?? null,
    total,
    paye,
    reste: total - paye,
    pourcentPaye: total ? Math.round((paye / total) * 100) : 0,
    retard: lignes.filter((l) => l.statut === 'en_retard').reduce((s, l) => s + l.reste, 0),
    prochaine: prochaine ? { montant: prochaine.reste, date: prochaine.echeance } : undefined,
    lignes,
    paiements: db.paiements.filter((p) => p.eleveIds.includes(eleveId) || p.affectations.some((a) => ids.has(a.ligneId))).sort((a, b) => b.dateHeure.localeCompare(a.dateHeure)).map((p) => dtoPaiement(ctx, p)),
    peutEncaisser: !c || ctx.peutSurCycle('finances', 'gerer', c.cycle),
    peutRemise: ctx.aPermission('finances.remise'),
    peutAnnuler: ctx.aPermission('finances.annuler'),
  };
}

function sessionDuJour(ctx: Contexte) {
  return ctx.db.sessionsCaisse.find((s) => s.date === ctx.aujourdhui && (ctx.aPermission('finances.caisse_partagee') || s.caissierId === ctx.membre!.id));
}

function caisse(ctx: Contexte): CaisseDto {
  const s = sessionDuJour(ctx);
  const especes = s ? ctx.db.paiements.filter((p) => p.mode === 'especes' && encaisse(p) && p.dateHeure.startsWith(s.date)).reduce((t, p) => t + p.montant, 0) : 0;
  return {
    date: ctx.aujourdhui,
    session: s ? { id: s.id, caissier: nomMembre(ctx.db, s.caissierId), ouverteLe: s.ouverteLe, fondInitial: s.fondInitial, clotureeLe: s.clotureeLe, especesComptees: s.especesComptees, ecart: s.ecart } : null,
    especesAttendues: (s?.fondInitial ?? 0) + especes,
    encaisseEspeces: especes,
    peutOuvrir: !s && ctx.perimetre.some((c) => ctx.peutSurCycle('finances', 'gerer', c)),
    peutCloturer: ctx.aPermission('finances.cloturer_caisse'),
  };
}

function recu(ctx: Contexte, p: Paiement): RecuDto {
  const db = ctx.db;
  const et = db.etablissement;
  return {
    reference: p.reference,
    dateHeure: p.dateHeure,
    etablissement: { nom: et.nom, quartier: et.quartier, commune: et.commune, telephone: et.telephone },
    payeur: p.payeur,
    eleves: p.eleveIds.map((id) => { const e = db.eleves.find((x) => x.id === id); return e ? `${e.prenom} ${e.nom}` : id; }),
    lignes: p.affectations.map((a) => ({ libelle: db.echeancier.find((l) => l.id === a.ligneId)?.libelle ?? '', montant: a.montant })),
    mode: p.mode,
    montant: p.montant,
    encaissePar: p.mode === 'orange_money' || p.mode === 'moov_money' ? 'En ligne' : nomMembre(db, p.encaisseParId),
    statut: p.statut,
    annulation: p.annulation ? { date: p.annulation.date, motif: p.annulation.motif, contreRecu: p.annulation.contreRecu } : undefined,
  };
}

function referencePour(ctx: Contexte, mode: ModePaiement): string {
  const d = ctx.maintenant;
  if (mode === 'orange_money' || mode === 'moov_money') return `MM-${pad(ctx.prochain('mobileMoney'), 5)}`;
  if (mode === 'virement') return `VIR-${pad(ctx.prochain('virements'))}`;
  return `REC-${d.slice(2, 4)}${d.slice(5, 7)}-${pad(ctx.prochain('recus'))}`;
}

function charger(ctx: Contexte): void {
  expirerEnCours(ctx.db);
}

export const ROUTES_FINANCES: Route[] = [
  {
    methode: 'GET',
    motif: '/finances/resume',
    handler: (ctx) => {
      ctx.exiger('finances', 'consulter');
      charger(ctx);
      return resume(ctx);
    },
  },
  {
    methode: 'GET',
    motif: '/finances/paiements',
    handler: (ctx) => {
      ctx.exiger('finances', 'consulter');
      charger(ctx);
      return paiementsVisibles(ctx).sort((a, b) => b.dateHeure.localeCompare(a.dateHeure)).map((p) => dtoPaiement(ctx, p));
    },
  },
  {
    methode: 'GET',
    motif: '/finances/echeances',
    handler: (ctx) => {
      ctx.exiger('finances', 'consulter');
      return impayes(ctx);
    },
  },
  {
    methode: 'GET',
    motif: '/finances/virements',
    handler: (ctx): VirementDto[] => {
      ctx.exiger('finances', 'consulter');
      const db = ctx.db;
      const imp = impayes(ctx);
      return db.paiements
        .filter((p) => p.statut === 'a_rapprocher')
        .sort((a, b) => a.dateHeure.localeCompare(b.dateHeure))
        .map((p) => {
          const mots = `${p.libelleBancaire ?? ''} ${p.payeur}`.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^A-Z]+/).filter((m) => m.length > 2);
          const suggestions = db.eleves
            .map((e) => {
              const reste1 = lignesEleve(db, e.id).reduce((s, l) => s + reste(l), 0);
              if (!reste1) return null;
              const nom = `${e.nom} ${e.prenom}`.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
              const payeur = payeurPrincipal(db, e);
              const nomPayeur = payeur ? `${payeur.nom} ${payeur.prenom}`.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : '';
              let pertinence = mots.filter((m) => nom.includes(m) || nomPayeur.includes(m)).length * 10;
              if (reste1 === p.montant || lignesEleve(db, e.id).some((l) => reste(l) === p.montant)) pertinence += 5;
              return pertinence >= 10 ? { eleveId: e.id, nom: `${e.prenom} ${e.nom}`, classeNom: classeDe(db, e.id)?.nom ?? '—', reste: reste1, pertinence } : null;
            })
            .filter((s): s is NonNullable<typeof s> => !!s)
            .sort((a, b) => b.pertinence - a.pertinence)
            .slice(0, 4);
          void imp;
          return { id: p.id, reference: p.reference, dateHeure: p.dateHeure, payeur: p.payeur, libelleBancaire: p.libelleBancaire ?? '', montant: p.montant, suggestions };
        });
    },
  },
  {
    methode: 'POST',
    motif: '/finances/virements/:id/rapprocher',
    handler: (ctx) => {
      ctx.exiger('finances', 'gerer');
      const p = ctx.db.paiements.find((x) => x.id === ctx.params['id']);
      if (!p || p.statut !== 'a_rapprocher') throw introuvable('Virement introuvable ou déjà rapproché');
      const { eleveId } = ctx.body as { eleveId: string };
      const e = ctx.db.eleves.find((x) => x.id === eleveId);
      if (!e) throw invalide("Choisir l'élève à associer.");
      if (!cyclesOk(ctx, eleveId, 'gerer')) throw refuse('Vous ne pouvez pas gérer les finances de ce cycle.');
      const lignes = lignesEleve(ctx.db, eleveId);
      const aff = repartir(lignes, p.montant);
      const total = aff.reduce((s, a) => s + a.montant, 0);
      if (total < p.montant) throw conflit(`Le virement (${p.montant} F) dépasse le reste dû de l'élève (${total} F).`);
      appliquer(ctx.db, aff);
      p.affectations = aff;
      p.eleveIds = [eleveId];
      p.statut = 'valide';
      p.encaisseParId = ctx.membre!.id;
      const r = payeurPrincipal(ctx.db, e);
      if (r) p.responsableId = r.id;
      ctx.journaliser('Virement rapproché', `${p.reference} → ${e.prenom} ${e.nom}`, undefined, `${p.montant} F`);
      ctx.notifierFamille(eleveId, 'Paiement reçu', `Kalanblown : paiement de ${p.montant.toLocaleString('fr-FR')} F reçu pour ${e.prenom}. Merci.`, { seulementPrincipal: true });
      return dtoPaiement(ctx, p);
    },
  },
  {
    methode: 'GET',
    motif: '/finances/frais',
    handler: (ctx): FraisDto[] => {
      ctx.exiger('finances', 'consulter');
      const db = ctx.db;
      return db.frais
        .filter((f) => ctx.cyclesVisibles.includes(f.cycle))
        .map((f) => ({
          id: f.id,
          libelle: f.libelle,
          type: f.type,
          cycle: f.cycle,
          niveaux: f.niveauIds.map((n) => db.niveaux.find((x) => x.id === n)?.libelle ?? n).join(', '),
          montant: f.montant,
          periodicite: f.periodicite,
          echeances: f.echeances.map((e) => `${e.libelle} (${e.date.split('-').reverse().join('/')})`).join(' · '),
          optionnel: f.optionnel,
        }));
    },
  },
  {
    methode: 'PUT',
    motif: '/finances/frais/:id',
    handler: (ctx) => {
      ctx.exiger('finances', 'gerer', 'global');
      const f = ctx.db.frais.find((x) => x.id === ctx.params['id']);
      if (!f) throw introuvable('Frais introuvable');
      const { montant } = ctx.body as { montant: number };
      if (!Number.isInteger(montant) || montant < 0) throw invalide('Le montant est un entier positif en francs CFA.');
      ctx.journaliser('Frais modifiés', f.libelle, `${f.montant} F`, `${montant} F`);
      f.montant = montant;
      return { ok: true };
    },
  },
  {
    methode: 'GET',
    motif: '/finances/eleve/:id',
    handler: (ctx) => {
      charger(ctx);
      return echeancierEleve(ctx, ctx.params['id']);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/paiements',
    handler: (ctx) => {
      const b = ctx.body as { eleveId: string; montant: number; mode: ModePaiement; ligneIds?: string[]; telephone?: string; payeur?: string };
      const db = ctx.db;
      const e = db.eleves.find((x) => x.id === b.eleveId);
      if (!e) throw invalide("Choisir l'élève concerné.");
      if (!cyclesOk(ctx, e.id, 'gerer')) throw refuse('Vous ne pouvez pas encaisser pour ce cycle.');
      if (!MODES.includes(b.mode)) throw invalide('Choisir un mode de paiement.');
      if (!Number.isInteger(b.montant) || b.montant <= 0) throw invalide('Le montant est un entier positif en francs CFA.');
      const dues = lignesEleve(db, e.id).filter((l) => reste(l) > 0 && (!b.ligneIds?.length || b.ligneIds.includes(l.id)));
      if (!dues.length) throw conflit('Aucune échéance à payer.');
      const resteTotal = dues.reduce((s, l) => s + reste(l), 0);
      if (b.montant > resteTotal) throw invalide(`Le montant dépasse le reste dû (${resteTotal.toLocaleString('fr-FR')} F).`);
      if (!db.parametres.finances.paiementPartiel && b.montant < resteTotal) throw invalide('Le paiement partiel est désactivé : régler la totalité des échéances choisies.');
      if (b.mode === 'especes') {
        const sess = sessionDuJour(ctx);
        if (!sess) throw conflit("Ouvrir la caisse avant d'encaisser des espèces.");
        if (sess.clotureeLe) throw conflit('La caisse du jour est clôturée.');
      }
      const mobile = b.mode === 'orange_money' || b.mode === 'moov_money';
      if (mobile && !/^\+?223\s?\d{2}(\s?\d{2}){3}$/.test((b.telephone ?? '').trim())) throw invalide('Numéro Mobile Money invalide (format +223 70 00 00 00).');
      const aff = repartir(dues, b.montant);
      const payeur = payeurPrincipal(db, e);
      const p: Paiement = {
        id: ctx.id('pay'),
        reference: referencePour(ctx, b.mode),
        dateHeure: ctx.maintenant,
        responsableId: payeur?.id,
        eleveIds: [e.id],
        payeur: b.payeur?.trim() || (payeur ? `${payeur.prenom} ${payeur.nom}` : '—'),
        mode: b.mode,
        telephone: mobile ? b.telephone!.trim() : undefined,
        montant: b.montant,
        encaisseParId: mobile ? undefined : ctx.membre!.id,
        statut: mobile ? 'en_cours' : 'valide',
        affectations: aff,
      };
      if (mobile) {
        const exp = new Date(`${ctx.maintenant}:00`.replace('T', 'T'));
        exp.setMinutes(exp.getMinutes() + db.parametres.finances.expirationMobileMinutes);
        p.expireLe = `${exp.getFullYear()}-${pad(exp.getMonth() + 1, 2)}-${pad(exp.getDate(), 2)}T${pad(exp.getHours(), 2)}:${pad(exp.getMinutes(), 2)}`;
      } else {
        appliquer(db, aff);
      }
      db.paiements.unshift(p);
      ctx.journaliser(mobile ? 'Paiement Mobile Money initié' : 'Paiement enregistré', `${p.reference} · ${e.prenom} ${e.nom}`, undefined, `${p.montant} F`);
      if (!mobile) ctx.notifierFamille(e.id, 'Reçu de paiement', `Kalanblown : paiement de ${p.montant.toLocaleString('fr-FR')} F reçu pour ${e.prenom} (réf. ${p.reference}). Merci.`, { seulementPrincipal: true });
      return dtoPaiement(ctx, p);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/paiements/:id/confirmer',
    handler: (ctx) => {
      ctx.exiger('finances', 'gerer');
      const p = ctx.db.paiements.find((x) => x.id === ctx.params['id']);
      if (!p) throw introuvable('Paiement introuvable');
      expirerEnCours(ctx.db);
      if (p.statut !== 'en_cours') throw conflit(p.statut === 'expire' ? 'La demande Mobile Money a expiré.' : 'Ce paiement n’est plus en attente.');
      const { issue } = ctx.body as { issue: 'succes' | 'echec' };
      if (issue === 'echec') {
        p.statut = 'annule';
        p.annulation = { date: ctx.maintenant, parId: ctx.membre!.id, motif: 'Refus ou échec côté opérateur', contreRecu: `CR-${p.reference}` };
        return dtoPaiement(ctx, p);
      }
      // Les échéances ont pu être payées entre-temps : on ne dépasse jamais le reste dû.
      const lignes = p.affectations.map((a) => ctx.db.echeancier.find((l) => l.id === a.ligneId)!).filter(Boolean);
      const aff = repartir(lignes, p.montant);
      if (aff.reduce((s, a) => s + a.montant, 0) < p.montant) throw conflit('Les échéances ont été réglées entre-temps : paiement à rembourser.');
      appliquer(ctx.db, aff);
      p.affectations = aff;
      p.statut = 'valide';
      ctx.journaliser('Paiement Mobile Money confirmé', p.reference, undefined, `${p.montant} F`);
      if (p.eleveIds[0]) ctx.notifierFamille(p.eleveIds[0], 'Reçu de paiement', `Kalanblown : paiement de ${p.montant.toLocaleString('fr-FR')} F reçu (réf. ${p.reference}). Merci.`, { seulementPrincipal: true });
      return dtoPaiement(ctx, p);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/paiements/:id/annuler',
    handler: (ctx) => {
      ctx.exigerPermission('finances.annuler', "Annuler un paiement est réservé à la direction et à la comptabilité.");
      const p = ctx.db.paiements.find((x) => x.id === ctx.params['id']);
      if (!p) throw introuvable('Paiement introuvable');
      if (p.statut !== 'valide') throw conflit('Seul un paiement validé peut être annulé.');
      const { motif } = ctx.body as { motif: string };
      if (!motif?.trim()) throw invalide("Le motif de l'annulation est obligatoire.");
      appliquer(ctx.db, p.affectations, -1);
      p.statut = 'annule';
      p.annulation = { date: ctx.maintenant, parId: ctx.membre!.id, motif: motif.trim(), contreRecu: `CR-${p.reference}` };
      ctx.journaliser('Paiement annulé', p.reference, `${p.montant} F`, motif.trim());
      return dtoPaiement(ctx, p);
    },
  },
  {
    methode: 'GET',
    motif: '/finances/paiements/:id/recu',
    handler: (ctx) => {
      ctx.exiger('finances', 'consulter');
      const p = ctx.db.paiements.find((x) => x.id === ctx.params['id']);
      if (!p) throw introuvable('Paiement introuvable');
      return recu(ctx, p);
    },
  },
  {
    methode: 'GET',
    motif: '/finances/caisse',
    handler: (ctx) => {
      ctx.exiger('finances', 'consulter');
      return caisse(ctx);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/caisse/ouvrir',
    handler: (ctx) => {
      ctx.exiger('finances', 'gerer');
      if (sessionDuJour(ctx)) throw conflit("La caisse du jour est déjà ouverte.");
      const { fondInitial } = ctx.body as { fondInitial: number };
      if (!Number.isInteger(fondInitial) || fondInitial < 0) throw invalide('Le fond de caisse est un entier positif.');
      ctx.db.sessionsCaisse.push({ id: `cs-${ctx.aujourdhui}`, date: ctx.aujourdhui, caissierId: ctx.membre!.id, ouverteLe: ctx.maintenant, fondInitial });
      ctx.journaliser('Caisse ouverte', ctx.aujourdhui, undefined, `${fondInitial} F`);
      return caisse(ctx);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/caisse/cloturer',
    handler: (ctx) => {
      ctx.exigerPermission('finances.cloturer_caisse', 'Clôturer la caisse est réservé à la comptabilité et à la direction.');
      const s = sessionDuJour(ctx);
      if (!s || s.clotureeLe) throw conflit('Aucune caisse ouverte à clôturer.');
      const { especesComptees, commentaire } = ctx.body as { especesComptees: number; commentaire?: string };
      if (!Number.isInteger(especesComptees) || especesComptees < 0) throw invalide('Saisir le montant des espèces comptées.');
      const attendu = caisse(ctx).especesAttendues;
      const ecart = especesComptees - attendu;
      if (ecart !== 0 && !commentaire?.trim()) throw invalide(`Écart de ${ecart.toLocaleString('fr-FR')} F : un commentaire est obligatoire.`);
      Object.assign(s, { clotureeLe: ctx.maintenant, especesComptees, ecart, commentaire: commentaire?.trim() });
      ctx.journaliser('Caisse clôturée', s.date, `${attendu} F attendus`, `${especesComptees} F comptés`);
      return caisse(ctx);
    },
  },
  {
    methode: 'POST',
    motif: '/finances/relances',
    handler: (ctx) => {
      ctx.exiger('finances', 'gerer');
      const { eleveIds } = (ctx.body ?? {}) as { eleveIds?: string[] };
      const seuil = ctx.db.parametres.finances.joursImpaye;
      let envoyees = 0;
      for (const i of impayes(ctx)) {
        if (eleveIds?.length ? !eleveIds.includes(i.eleveId) : i.joursRetard < seuil) continue;
        const e = ctx.db.eleves.find((x) => x.id === i.eleveId)!;
        const p = payeurPrincipal(ctx.db, e);
        if (!p) continue;
        if (ctx.db.relances.some((r) => r.responsableId === p.id && joursEntre(r.date, ctx.maintenant) < 7 && !eleveIds?.length)) continue;
        ctx.notifierFamille(e.id, 'Relance de paiement', `Kalanblown : il reste ${i.reste.toLocaleString('fr-FR')} F à régler pour ${e.prenom}. Merci de passer à la comptabilité ou de payer par Mobile Money.`, { sms: true, seulementPrincipal: true });
        ctx.db.relances.push({ id: ctx.id('rel'), responsableId: p.id, date: ctx.maintenant, canal: 'sms', montant: i.reste, automatique: false });
        envoyees++;
      }
      ctx.journaliser('Relances envoyées', `${envoyees} famille(s)`);
      return { envoyees };
    },
  },
  {
    methode: 'POST',
    motif: '/finances/remise',
    handler: (ctx) => {
      ctx.exigerPermission('finances.remise', 'Accorder une remise est réservé à la direction et à la comptabilité.');
      const { ligneId, montant, motif } = ctx.body as { ligneId: string; montant: number; motif: string };
      const l = ctx.db.echeancier.find((x) => x.id === ligneId);
      if (!l) throw introuvable('Échéance introuvable');
      if (!Number.isInteger(montant) || montant <= 0) throw invalide('Le montant de la remise est un entier positif.');
      if (!motif?.trim()) throw invalide('Le motif de la remise est obligatoire.');
      if (montant > reste(l)) throw invalide(`La remise dépasse le reste dû de l'échéance (${reste(l)} F).`);
      l.remise += montant;
      l.motifRemise = motif.trim();
      ctx.journaliser('Remise accordée', l.libelle, undefined, `${montant} F · ${motif.trim()}`);
      return echeancierEleve(ctx, l.eleveId);
    },
  },
];
void net;
