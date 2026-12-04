import { AnnonceDto, CiblesAnnonceDto, ConversationDto, FilMessagesDto, MessageDto, ModeleMessageDto } from '../../../util-modeles/dto';
import { CYCLES, CYCLE_CODES, CycleCode, libelleCycle } from '../../../util-modeles/cycles';
import { Annonce, Canal, Message, Responsable } from '../../../util-modeles/modeles';
import { Contexte, Route } from '../contexte';
import { conflit, introuvable, invalide, refuse } from '../erreurs';
import { nomMembre } from '../service-bulletins';
import { elevesCibles } from '../service-annonces';
import { AUTEUR_AUTOMATIQUE } from '../planificateur';
import { classeDe, payeurPrincipal } from '../service-finances';

const MODELES: ModeleMessageDto[] = [
  { id: 'mod-paiement', titre: 'Rappel de paiement', contenu: 'Bonjour, nous vous rappelons qu\'une échéance de scolarité reste à régler pour {prenom}. Merci de passer à la comptabilité ou de payer par Mobile Money.' },
  { id: 'mod-absence', titre: 'Absence non justifiée', contenu: 'Bonjour, {prenom} était absent(e) aujourd\'hui. Merci de nous indiquer le motif de l\'absence.' },
  { id: 'mod-reunion', titre: 'Convocation à une réunion', contenu: 'Bonjour, nous vous invitons à une réunion concernant {prenom}. Merci de confirmer votre présence.' },
  { id: 'mod-sortie', titre: 'Autorisation de sortie', contenu: 'Bonjour, une sortie pédagogique est prévue pour la classe de {prenom}. Une autorisation signée est demandée.' },
  { id: 'mod-felicitations', titre: 'Félicitations', contenu: 'Bonjour, nous tenons à féliciter {prenom} pour ses efforts et ses progrès ce trimestre.' },
  { id: 'mod-documents', titre: 'Pièces manquantes', contenu: 'Bonjour, il manque encore des pièces au dossier de {prenom}. Merci de les déposer au secrétariat.' },
];

const canalDe = (r: Responsable | undefined): Canal => (r?.aApplication ? 'app' : r?.canaux.includes('whatsapp') ? 'whatsapp' : 'sms');

function nomResp(r: Responsable | undefined): string {
  return r ? `${r.prenom} ${r.nom}` : 'Famille';
}

function visible(ctx: Contexte, eleveId: string): boolean {
  const c = classeDe(ctx.db, eleveId);
  return !c || ctx.cyclesVisibles.includes(c.cycle);
}

function dtoMessage(ctx: Contexte, m: Message): MessageDto {
  const r = m.sens === 'famille' ? ctx.db.responsables.find((x) => x.id === m.auteurId) : undefined;
  return {
    id: m.id,
    dateHeure: m.dateHeure,
    sens: m.sens,
    auteur: m.sens === 'ecole' ? nomMembre(ctx.db, m.auteurId) : r ? `${nomResp(r)} · ${r.lien.toLowerCase()}` : 'Famille',
    contenu: m.contenu,
    canal: m.canal,
    lu: m.lu,
    pieceJointe: m.pieceJointe,
  };
}

function fil(ctx: Contexte, eleveId: string): FilMessagesDto {
  const db = ctx.db;
  const e = db.eleves.find((x) => x.id === eleveId);
  if (!e) throw introuvable('Élève introuvable');
  const c = classeDe(db, eleveId);
  if (c) ctx.exigerSurCycle('communication', 'consulter', c.cycle);
  const p = payeurPrincipal(db, e);
  return {
    eleveId,
    eleveNom: `${e.prenom} ${e.nom}`,
    classeNom: c?.nom ?? '—',
    cycle: c?.cycle ?? null,
    contact: p ? { nom: nomResp(p), lien: p.lien, telephone: p.telephone, canaux: p.canaux, aApplication: p.aApplication } : null,
    messages: db.messages.filter((m) => m.eleveId === eleveId).sort((a, b) => a.dateHeure.localeCompare(b.dateHeure)).map((m) => dtoMessage(ctx, m)),
    peutEcrire: !c || ctx.peutSurCycle('communication', 'gerer', c.cycle),
  };
}

/** Un nouvel échange ressort la conversation des archives. */
function desarchiver(ctx: Contexte, eleveId: string): void {
  if (ctx.db.conversationsArchivees) ctx.db.conversationsArchivees = ctx.db.conversationsArchivees.filter((id) => id !== eleveId);
}

function cyclesCibles(ctx: Contexte, cible: Annonce['cible']): CycleCode[] {
  const db = ctx.db;
  if (cible.type === 'etablissement') return [...CYCLE_CODES];
  if (cible.type === 'cycle') return cible.ids as CycleCode[];
  const res = new Set<CycleCode>();
  for (const id of cible.ids) {
    const c = cible.type === 'classe' ? db.classes.find((x) => x.id === id) : db.classes.find((x) => x.niveauId === id);
    if (c) res.add(c.cycle);
  }
  return [...res];
}

function libelleCible(ctx: Contexte, cible: Annonce['cible']): string {
  const db = ctx.db;
  switch (cible.type) {
    case 'etablissement':
      return 'Tous les parents';
    case 'cycle':
      return cible.ids.map((c) => `Tous les parents · ${libelleCycle(c)}`).join(', ');
    case 'niveau':
      return cible.ids.map((id) => `Niveau ${db.niveaux.find((n) => n.id === id)?.libelle ?? id}`).join(', ');
    case 'classe':
      return cible.ids.map((id) => `Classe ${db.classes.find((c) => c.id === id)?.nom ?? id}`).join(', ');
  }
}

function peutAnnoncer(ctx: Contexte, cible: Annonce['cible']): boolean {
  const cycles = cyclesCibles(ctx, cible);
  if (!cycles.length || !cycles.every((c) => ctx.peutSurCycle('communication', 'gerer', c))) return false;
  if (cible.type === 'classe') return true;
  const tousCycles = CYCLE_CODES.every((c) => ctx.peutSurCycle('communication', 'gerer', c));
  return ctx.aPermission('communication.annonce_cycle') || tousCycles;
}

function dtoAnnonce(ctx: Contexte, a: Annonce): AnnonceDto {
  const reps = a.action?.reponses ?? [];
  return {
    id: a.id,
    titre: a.titre,
    contenu: a.contenu,
    cibleLibelle: libelleCible(ctx, a.cible),
    cibleType: a.cible.type,
    auteur: a.auteurId === AUTEUR_AUTOMATIQUE ? 'Envoi automatique' : nomMembre(ctx.db, a.auteurId),
    creeLe: a.creeLe,
    programmeeLe: a.programmeeLe,
    envoyeeLe: a.envoyeeLe,
    statut: a.statut,
    destinataires: a.destinataires,
    lus: a.lus,
    action: a.action
      ? {
          type: a.action.type,
          libelle: a.action.libelle,
          echeance: a.action.echeance,
          oui: reps.filter((r) => r.reponse === 'oui').length,
          non: reps.filter((r) => r.reponse === 'non').length,
          sansReponse: Math.max(0, a.destinataires - reps.length),
        }
      : undefined,
    peutGerer: a.auteurId === ctx.membre?.id || ctx.membre?.fonctionId === 'fn-direction',
  };
}

function annonceVisible(ctx: Contexte, a: Annonce): boolean {
  return cyclesCibles(ctx, a.cible).some((c) => ctx.cyclesVisibles.includes(c)) || a.auteurId === ctx.membre?.id;
}

export const ROUTES_COMMUNICATION: Route[] = [
  {
    methode: 'GET',
    motif: '/communication/conversations',
    handler: (ctx): ConversationDto[] => {
      ctx.exiger('communication', 'consulter');
      const db = ctx.db;
      const parEleve = new Map<string, Message[]>();
      for (const m of db.messages) {
        if (!visible(ctx, m.eleveId)) continue;
        (parEleve.get(m.eleveId) ?? parEleve.set(m.eleveId, []).get(m.eleveId)!).push(m);
      }
      const res: ConversationDto[] = [];
      for (const [eleveId, ms] of parEleve) {
        const e = db.eleves.find((x) => x.id === eleveId);
        if (!e) continue;
        const c = classeDe(db, eleveId);
        const tri = [...ms].sort((a, b) => b.dateHeure.localeCompare(a.dateHeure));
        res.push({
          eleveId,
          eleveNom: `${e.prenom} ${e.nom}`,
          classeNom: c?.nom ?? '—',
          cycle: c?.cycle ?? null,
          contact: nomResp(payeurPrincipal(db, e)),
          dernier: { contenu: tri[0].contenu, dateHeure: tri[0].dateHeure, sens: tri[0].sens },
          nonLus: ms.filter((m) => m.sens === 'famille' && !m.lu).length,
          total: ms.length,
          archivee: !!db.conversationsArchivees?.includes(eleveId),
          peutArchiver: !c || ctx.peutSurCycle('communication', 'gerer', c.cycle),
        });
      }
      return res.sort((a, b) => b.dernier.dateHeure.localeCompare(a.dernier.dateHeure));
    },
  },
  {
    methode: 'GET',
    motif: '/communication/eleve/:id',
    handler: (ctx) => fil(ctx, ctx.params['id']),
  },
  {
    methode: 'POST',
    motif: '/communication/eleve/:id/lire',
    handler: (ctx) => {
      const f = fil(ctx, ctx.params['id']);
      if (!f.peutEcrire) throw refuse('Vous ne pouvez pas gérer les messages de ce cycle.');
      for (const m of ctx.db.messages) if (m.eleveId === f.eleveId && m.sens === 'famille') m.lu = true;
      return fil(ctx, f.eleveId);
    },
  },
  {
    methode: 'POST',
    motif: '/communication/eleve/:id/archiver',
    handler: (ctx) => {
      const f = fil(ctx, ctx.params['id']);
      if (!f.peutEcrire) throw refuse('Vous ne pouvez pas gérer les messages de ce cycle.');
      const archiver = (ctx.body as { archiver?: boolean })?.archiver !== false;
      desarchiver(ctx, f.eleveId);
      if (archiver) (ctx.db.conversationsArchivees ??= []).push(f.eleveId);
      ctx.journaliser(archiver ? 'Conversation archivée' : 'Conversation désarchivée', f.eleveNom);
      return { archivee: archiver };
    },
  },
  {
    methode: 'POST',
    motif: '/communication/messages',
    handler: (ctx) => {
      const b = ctx.body as { eleveId: string; contenu: string; pieceJointe?: string };
      const db = ctx.db;
      const e = db.eleves.find((x) => x.id === b.eleveId);
      if (!e) throw invalide("Choisir l'élève concerné.");
      const c = classeDe(db, e.id);
      if (c) ctx.exigerSurCycle('communication', 'gerer', c.cycle);
      const contenu = (b.contenu ?? '').trim();
      if (!contenu) throw invalide('Écrire un message.');
      if (contenu.length > 1000) throw invalide('Message trop long (1 000 caractères au plus).');
      const p = payeurPrincipal(db, e);
      if (!p) throw conflit("Cet élève n'a pas de responsable à contacter.");
      const m: Message = { id: ctx.id('msg'), eleveId: e.id, dateHeure: ctx.maintenant, sens: 'ecole', auteurId: ctx.membre!.id, contenu, pieceJointe: b.pieceJointe?.trim() || undefined, lu: false, canal: canalDe(p) };
      db.messages.push(m);
      desarchiver(ctx, e.id);
      ctx.notifierFamille(e.id, 'Message de l’école', contenu, { seulementPrincipal: true });
      ctx.journaliser('Message envoyé', `${e.prenom} ${e.nom}`);
      return dtoMessage(ctx, m);
    },
  },
  {
    methode: 'POST',
    motif: '/communication/eleve/:id/reponse-demo',
    handler: (ctx) => {
      const f = fil(ctx, ctx.params['id']);
      if (!f.peutEcrire) throw refuse('Vous ne pouvez pas gérer les messages de ce cycle.');
      const e = ctx.db.eleves.find((x) => x.id === f.eleveId)!;
      const p = payeurPrincipal(ctx.db, e);
      const contenu = ((ctx.body as { contenu?: string })?.contenu ?? '').trim();
      if (!contenu) throw invalide('Écrire la réponse de la famille.');
      const m: Message = { id: ctx.id('msg'), eleveId: e.id, dateHeure: ctx.maintenant, sens: 'famille', auteurId: p?.id ?? '', contenu, lu: false, canal: p?.canaux.includes('whatsapp') && !p.aApplication ? 'whatsapp' : canalDe(p) };
      ctx.db.messages.push(m);
      desarchiver(ctx, e.id);
      return dtoMessage(ctx, m);
    },
  },
  {
    methode: 'GET',
    motif: '/communication/modeles',
    handler: () => MODELES,
  },
  {
    methode: 'GET',
    motif: '/communication/cibles',
    handler: (ctx): CiblesAnnonceDto => {
      ctx.exiger('communication', 'consulter');
      const ok = (c: CycleCode) => ctx.peutSurCycle('communication', 'gerer', c);
      const gerables = ctx.db.classes.filter((c) => ok(c.cycle));
      const tous = CYCLE_CODES.every(ok);
      const grandes = ctx.aPermission('communication.annonce_cycle') || tous;
      return {
        cycles: grandes ? CYCLES.filter((c) => ok(c.code)).map((c) => ({ code: c.code, libelle: c.libelle })) : [],
        niveaux: grandes ? ctx.db.niveaux.filter((n) => ok(n.cycle)).map((n) => ({ id: n.id, libelle: n.libelle, cycle: n.cycle })) : [],
        classes: gerables.map((c) => ({ id: c.id, libelle: c.nom, cycle: c.cycle })),
        etablissementPossible: grandes && tous,
      };
    },
  },
  {
    methode: 'GET',
    motif: '/communication/annonces',
    handler: (ctx) => {
      ctx.exiger('communication', 'consulter');
      return ctx.db.annonces
        .filter((a) => annonceVisible(ctx, a))
        .sort((a, b) => (b.envoyeeLe ?? b.programmeeLe ?? b.creeLe).localeCompare(a.envoyeeLe ?? a.programmeeLe ?? a.creeLe))
        .map((a) => dtoAnnonce(ctx, a));
    },
  },
  {
    methode: 'POST',
    motif: '/communication/annonces',
    handler: (ctx) => {
      const b = ctx.body as {
        titre: string;
        contenu: string;
        cible: Annonce['cible'];
        mode: 'envoyer' | 'programmer' | 'brouillon';
        programmeeLe?: string;
        action?: { type: 'autorisation' | 'coupon' | 'confirmation'; libelle: string; echeance?: string };
      };
      if (!b.titre?.trim()) throw invalide("Donner un titre à l'annonce.");
      if (!b.contenu?.trim()) throw invalide("Écrire le texte de l'annonce.");
      if (!b.cible?.type || (b.cible.type !== 'etablissement' && !b.cible.ids?.length)) throw invalide('Choisir à qui s\'adresse l\'annonce.');
      if (!peutAnnoncer(ctx, b.cible)) throw refuse("Vous ne pouvez pas envoyer d'annonce à ce public (annonce à un cycle ou à l'établissement : directeur de cycle, secrétariat ou direction).");
      if (b.mode === 'programmer' && (!b.programmeeLe || b.programmeeLe <= ctx.maintenant)) throw invalide("Choisir une date et une heure d'envoi à venir.");
      if (b.action && !b.action.libelle?.trim()) throw invalide('Indiquer ce que la famille doit confirmer.');
      const eleves = elevesCibles(ctx.db, b.cible);
      if (!eleves.length) throw conflit("Aucun élève n'est concerné par ce public.");
      const a: Annonce = {
        id: ctx.id('ann'),
        titre: b.titre.trim(),
        contenu: b.contenu.trim(),
        cible: { type: b.cible.type, ids: b.cible.ids ?? [] },
        auteurId: ctx.membre!.id,
        creeLe: ctx.maintenant,
        statut: b.mode === 'envoyer' ? 'envoyee' : b.mode === 'programmer' ? 'programmee' : 'brouillon',
        destinataires: eleves.length,
        lus: 0,
        action: b.action ? { type: b.action.type, libelle: b.action.libelle.trim(), echeance: b.action.echeance || undefined, reponses: [] } : undefined,
      };
      if (a.statut === 'envoyee') a.envoyeeLe = ctx.maintenant;
      if (a.statut === 'programmee') a.programmeeLe = b.programmeeLe;
      ctx.db.annonces.unshift(a);
      ctx.journaliser(a.statut === 'envoyee' ? 'Annonce envoyée' : a.statut === 'programmee' ? 'Annonce programmée' : 'Annonce enregistrée', a.titre, undefined, `${a.destinataires} destinataires`);
      return dtoAnnonce(ctx, a);
    },
  },
  {
    methode: 'POST',
    motif: '/communication/annonces/:id/envoyer',
    handler: (ctx) => {
      const a = ctx.db.annonces.find((x) => x.id === ctx.params['id']);
      if (!a) throw introuvable('Annonce introuvable');
      if (!peutAnnoncer(ctx, a.cible)) throw refuse("Vous ne pouvez pas envoyer d'annonce à ce public.");
      if (a.statut === 'envoyee') throw conflit('Cette annonce est déjà envoyée.');
      a.statut = 'envoyee';
      a.envoyeeLe = ctx.maintenant;
      a.programmeeLe = undefined;
      a.destinataires = elevesCibles(ctx.db, a.cible).length;
      ctx.journaliser('Annonce envoyée', a.titre, undefined, `${a.destinataires} destinataires`);
      return dtoAnnonce(ctx, a);
    },
  },
  {
    methode: 'DELETE',
    motif: '/communication/annonces/:id',
    handler: (ctx) => {
      const a = ctx.db.annonces.find((x) => x.id === ctx.params['id']);
      if (!a) throw introuvable('Annonce introuvable');
      if (a.statut === 'envoyee') throw conflit("Une annonce envoyée ne peut plus être supprimée.");
      if (a.auteurId !== ctx.membre?.id && ctx.membre?.fonctionId !== 'fn-direction') throw refuse("Seul l'auteur ou la direction peut supprimer cette annonce.");
      ctx.db.annonces = ctx.db.annonces.filter((x) => x.id !== a.id);
      ctx.journaliser('Annonce supprimée', a.titre);
      return { ok: true };
    },
  },
];
