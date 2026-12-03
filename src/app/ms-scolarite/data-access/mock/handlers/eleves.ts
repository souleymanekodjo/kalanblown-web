import { statutRemplissage } from '../../../util-calculs/calculs';
import { ClasseDto, EleveListeDto } from '../../../util-modeles/dto';
import { Contexte, Route, dateDe } from '../contexte';
import { conflit, introuvable, invalide } from '../erreurs';
import { activitesEleve, classeDeEleve, ficheEleve, responsablesFiche, soldeEleve, statutDossier } from '../service-eleves';
import { Eleve } from '../../../util-modeles/modeles';

/** Élève accessible : son cycle doit être dans le périmètre et le droit « élèves » suffisant (RG-ACC). */
function eleveAccessible(ctx: Contexte, id: string, niveau: 'consulter' | 'gerer' = 'consulter'): Eleve {
  const eleve = ctx.db.eleves.find((e) => e.id === id);
  if (!eleve) throw introuvable('Élève introuvable');
  const classe = classeDeEleve(ctx.db, id);
  if (classe) ctx.exigerSurCycle('eleves', niveau, classe.cycle);
  else ctx.exiger('eleves', niveau, 'global');
  return eleve;
}

export function dtoClasse(ctx: Contexte, classeId: string): ClasseDto {
  const db = ctx.db;
  const c = db.classes.find((x) => x.id === classeId)!;
  const niveau = db.niveaux.find((n) => n.id === c.niveauId);
  const ids = db.inscriptions.filter((i) => i.active && i.classeId === c.id).map((i) => i.eleveId);
  const eleves = ids.map((id) => db.eleves.find((e) => e.id === id)!).filter(Boolean);
  const titulaire = db.membres.find((m) => m.id === c.titulaireId);
  const salle = db.salles.find((s) => s.id === c.salleId);
  return {
    id: c.id,
    nom: c.nom,
    cycle: c.cycle,
    niveauId: c.niveauId,
    niveauNom: niveau?.libelle ?? '',
    effectif: eleves.length,
    filles: eleves.filter((e) => e.sexe === 'F').length,
    garcons: eleves.filter((e) => e.sexe === 'M').length,
    capacite: c.capacite,
    titulaireId: c.titulaireId,
    titulaireNom: titulaire ? `${titulaire.prenom} ${titulaire.nom}` : '—',
    salleNom: salle?.nom ?? '—',
    examen: niveau?.examen === 'DEF' ? 'DEF' : niveau?.examen === 'Bac' ? 'Bac' : '—',
    statut: statutRemplissage(eleves.length, c.capacite, db.parametres.classes.seuilPresqueComplet),
  };
}

export const ROUTES_ELEVES: Route[] = [
  {
    methode: 'GET',
    motif: '/eleves',
    handler: (ctx): EleveListeDto[] => {
      ctx.exiger('eleves', 'consulter');
      const db = ctx.db;
      const cycles = new Set(ctx.cyclesVisibles.filter((c) => ctx.peutSurCycle('eleves', 'consulter', c)));
      const classes = new Map(db.classes.map((c) => [c.id, c]));
      const niveaux = new Map(db.niveaux.map((n) => [n.id, n]));
      const resp = new Map(db.responsables.map((r) => [r.id, r]));
      const insc = new Map(db.inscriptions.filter((i) => i.active).map((i) => [i.eleveId, i.classeId]));
      const res: EleveListeDto[] = [];
      for (const e of db.eleves) {
        const classe = classes.get(insc.get(e.id) ?? '');
        if (classe ? !cycles.has(classe.cycle) : this_global(ctx) === false) continue;
        const lien = e.responsables.find((l) => l.principal) ?? e.responsables[0];
        const parent = lien ? resp.get(lien.responsableId) : undefined;
        res.push({
          id: e.id,
          matricule: e.matricule,
          nom: e.nom,
          prenom: e.prenom,
          sexe: e.sexe,
          dateNaissance: e.dateNaissance,
          classeId: classe?.id ?? null,
          classeNom: classe?.nom ?? '—',
          cycle: classe?.cycle ?? null,
          niveauNom: niveaux.get(classe?.niveauId ?? '')?.libelle ?? '',
          parentNom: parent ? `${parent.prenom} ${parent.nom}` : '',
          parentTel: parent?.telephone ?? '',
          statut: statutDossier(db, e),
          soldeDu: soldeEleve(db, e.id).impaye,
        });
      }
      return res;
    },
  },
  {
    methode: 'GET',
    motif: '/eleves/:id',
    handler: (ctx) => ficheEleve(ctx.db, eleveAccessible(ctx, ctx.params['id'])),
  },
  {
    methode: 'GET',
    motif: '/eleves/:id/historique',
    handler: (ctx) => {
      const e = eleveAccessible(ctx, ctx.params['id']);
      return activitesEleve(ctx.db, e, classeDeEleve(ctx.db, e.id));
    },
  },
  {
    methode: 'PUT',
    motif: '/eleves/:id',
    handler: (ctx) => {
      const e = eleveAccessible(ctx, ctx.params['id'], 'gerer');
      const b = ctx.body as Partial<Pick<Eleve, 'nom' | 'prenom' | 'sexe' | 'dateNaissance' | 'lieuNaissance' | 'adresse' | 'sante' | 'personnesAutorisees' | 'consentementPhotos'>>;
      if (b.nom !== undefined && !b.nom.trim()) throw invalide('Le nom est obligatoire');
      if (b.prenom !== undefined && !b.prenom.trim()) throw invalide('Le prénom est obligatoire');
      if (b.dateNaissance && b.dateNaissance > dateDe(ctx.maintenant)) throw invalide('La date de naissance ne peut pas être dans le futur');
      const avant = JSON.stringify({ nom: e.nom, prenom: e.prenom, adresse: e.adresse });
      Object.assign(e, b);
      ctx.journaliser('Modification de la fiche élève', `${e.prenom} ${e.nom}`, avant, JSON.stringify({ nom: e.nom, prenom: e.prenom, adresse: e.adresse }));
      return ficheEleve(ctx.db, e);
    },
  },
  {
    methode: 'PUT',
    motif: '/responsables/:id',
    handler: (ctx) => {
      const r = ctx.db.responsables.find((x) => x.id === ctx.params['id']);
      if (!r) throw introuvable('Responsable introuvable');
      const enfant = ctx.db.eleves.find((e) => e.responsables.some((l) => l.responsableId === r.id));
      if (enfant) eleveAccessible(ctx, enfant.id, 'gerer');
      const b = ctx.body as Partial<typeof r>;
      if (b.telephone !== undefined && !/^\+223 ?\d{2} ?\d{2} ?\d{2} ?\d{2}$/.test(b.telephone.trim())) throw invalide('Numéro invalide : format +223 XX XX XX XX');
      Object.assign(r, { ...b, id: r.id });
      ctx.journaliser('Modification d\'un responsable', `${r.prenom} ${r.nom}`);
      return r;
    },
  },
  {
    methode: 'POST',
    motif: '/eleves/:id/documents',
    handler: (ctx) => {
      const e = eleveAccessible(ctx, ctx.params['id'], 'gerer');
      const b = ctx.body as { type: import('../../../util-modeles/modeles').TypeDocument; nom: string; dateExpiration?: string; fichier?: string };
      if (!b.nom?.trim()) throw invalide('Nom du document obligatoire');
      const d = { id: ctx.id('doc'), eleveId: e.id, type: b.type ?? 'autre', nom: b.nom.trim(), dateReception: dateDe(ctx.maintenant), dateExpiration: b.dateExpiration, fichier: b.fichier };
      ctx.db.documents.push(d);
      ctx.journaliser('Document ajouté', `${e.prenom} ${e.nom} · ${d.nom}`);
      return d;
    },
  },
  {
    methode: 'POST',
    motif: '/eleves/:id/changer-classe',
    handler: (ctx) => {
      const e = eleveAccessible(ctx, ctx.params['id'], 'gerer');
      const { classeId, motif } = ctx.body as { classeId: string; motif: string };
      const cible = ctx.db.classes.find((c) => c.id === classeId);
      if (!cible) throw introuvable('Classe introuvable');
      if (!motif?.trim()) throw invalide('Le motif du changement de classe est obligatoire');
      ctx.exigerSurCycle('eleves', 'gerer', cible.cycle);
      const actuelle = ctx.db.inscriptions.find((i) => i.eleveId === e.id && i.active);
      if (actuelle?.classeId === cible.id) throw conflit("L'élève est déjà dans cette classe");
      const effectif = ctx.db.inscriptions.filter((i) => i.active && i.classeId === cible.id).length;
      const niveauAncien = ctx.db.classes.find((c) => c.id === actuelle?.classeId)?.niveauId;
      if (niveauAncien && niveauAncien !== cible.niveauId) throw invalide("Le changement de classe se fait au sein du même niveau");
      if (effectif >= cible.capacite) throw conflit(`${cible.nom} est complète (${effectif}/${cible.capacite})`, { code: 'classe_complete' });
      if (actuelle) actuelle.active = false;
      ctx.db.inscriptions.push({ id: ctx.id('ins'), eleveId: e.id, classeId: cible.id, anneeId: actuelle?.anneeId ?? ctx.db.annees[0].id, date: dateDe(ctx.maintenant), active: true, motifChangement: motif.trim() });
      ctx.journaliser('Changement de classe', `${e.prenom} ${e.nom}`, ctx.db.classes.find((c) => c.id === actuelle?.classeId)?.nom, cible.nom);
      return ficheEleve(ctx.db, e);
    },
  },
  {
    methode: 'POST',
    motif: '/eleves/:id/sortie',
    handler: (ctx) => {
      const e = eleveAccessible(ctx, ctx.params['id'], 'gerer');
      ctx.exigerPermission('eleves.archiver', "Archiver ou faire sortir un élève demande la permission « Archiver les dossiers ».");
      const b = ctx.body as { type: 'transfert' | 'abandon' | 'exclusion'; motif: string; etablissementAccueil?: string };
      if (!b.motif?.trim()) throw invalide('Le motif est obligatoire');
      if (e.etat !== 'actif') throw conflit("Cet élève n'est plus actif");
      e.etat = 'sorti';
      e.sortie = { date: dateDe(ctx.maintenant), type: b.type, motif: b.motif.trim(), etablissementAccueil: b.etablissementAccueil };
      const ins = ctx.db.inscriptions.find((i) => i.eleveId === e.id && i.active);
      if (ins) {
        ins.active = false;
        ins.decision = 'quitte';
      }
      ctx.journaliser('Sortie d\'un élève', `${e.prenom} ${e.nom}`, 'Actif', `Sorti (${b.type})`);
      return ficheEleve(ctx.db, e);
    },
  },
  {
    methode: 'GET',
    motif: '/classes',
    handler: (ctx) => {
      ctx.exiger('eleves', 'consulter');
      const cycles = new Set(ctx.cyclesVisibles);
      return ctx.db.classes.filter((c) => cycles.has(c.cycle)).map((c) => dtoClasse(ctx, c.id));
    },
  },
  {
    methode: 'GET',
    motif: '/classes/:id',
    handler: (ctx) => {
      const c = ctx.db.classes.find((x) => x.id === ctx.params['id']);
      if (!c) throw introuvable('Classe introuvable');
      ctx.exigerSurCycle('eleves', 'consulter', c.cycle);
      const ids = ctx.db.inscriptions.filter((i) => i.active && i.classeId === c.id).map((i) => i.eleveId);
      const eleves = ids
        .map((id) => ctx.db.eleves.find((e) => e.id === id)!)
        .filter(Boolean)
        .sort((a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom))
        .map((e) => ({ id: e.id, matricule: e.matricule, nom: e.nom, prenom: e.prenom, sexe: e.sexe, statut: statutDossier(ctx.db, e), parent: responsablesFiche(ctx.db, e)[0]?.nom ?? '' }));
      const enseignants = ctx.db.affectations
        .filter((a) => a.classeId === c.id)
        .map((a) => {
          const m = ctx.db.membres.find((x) => x.id === a.membreId);
          return { membreId: a.membreId, nom: m ? `${m.prenom} ${m.nom}` : '', role: a.role, matiereId: a.matiereId };
        });
      return { classe: dtoClasse(ctx, c.id), eleves, enseignants };
    },
  },
  {
    methode: 'POST',
    motif: '/classes',
    handler: (ctx) => {
      const b = ctx.body as { niveauId: string; lettre: string; capacite: number; salleId?: string; titulaireId?: string };
      const niveau = ctx.db.niveaux.find((n) => n.id === b.niveauId);
      if (!niveau) throw invalide('Niveau obligatoire');
      ctx.exigerSurCycle('parametres', 'gerer', niveau.cycle);
      if (!b.lettre?.trim()) throw invalide('La lettre de la classe est obligatoire');
      if (!(b.capacite > 0)) throw invalide('La capacité doit être supérieure à zéro');
      const nom = `${niveau.libelle} ${b.lettre.trim().toUpperCase()}`;
      if (ctx.db.classes.some((c) => c.nom.toLowerCase() === nom.toLowerCase())) throw conflit(`La classe « ${nom} » existe déjà`);
      const c = { id: ctx.id('cls'), anneeId: ctx.db.annees.find((a) => a.active)!.id, niveauId: niveau.id, cycle: niveau.cycle, nom, lettre: b.lettre.trim().toUpperCase(), capacite: b.capacite, salleId: b.salleId, titulaireId: b.titulaireId };
      ctx.db.classes.push(c);
      ctx.journaliser('Création de classe', nom);
      return dtoClasse(ctx, c.id);
    },
  },
  {
    methode: 'PUT',
    motif: '/classes/:id',
    handler: (ctx) => {
      const c = ctx.db.classes.find((x) => x.id === ctx.params['id']);
      if (!c) throw introuvable('Classe introuvable');
      ctx.exigerSurCycle('parametres', 'gerer', c.cycle);
      const b = ctx.body as { capacite?: number; salleId?: string; titulaireId?: string };
      if (b.capacite !== undefined) {
        const effectif = ctx.db.inscriptions.filter((i) => i.active && i.classeId === c.id).length;
        if (b.capacite < effectif) throw conflit(`La capacité ne peut pas être inférieure à l'effectif actuel (${effectif})`);
        c.capacite = b.capacite;
      }
      if (b.salleId !== undefined) c.salleId = b.salleId || undefined;
      if (b.titulaireId !== undefined) c.titulaireId = b.titulaireId || undefined;
      ctx.journaliser('Modification de classe', c.nom);
      return dtoClasse(ctx, c.id);
    },
  },
];

function this_global(ctx: Contexte): boolean {
  return ctx.espace === 'global';
}
