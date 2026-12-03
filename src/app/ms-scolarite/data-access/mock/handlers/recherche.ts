import { ResultatRecherche } from '@shared/ms/descripteur';
import { contientTexte } from '@shared/utils/format';
import { Route } from '../contexte';

/** Recherche globale (Ctrl K) : élèves, familles, classes — bornée au périmètre de l'utilisateur. */
export const ROUTES_RECHERCHE: Route[] = [
  {
    methode: 'GET',
    motif: '/recherche',
    handler: (ctx): ResultatRecherche[] => {
      const q = (ctx.query.get('q') ?? '').trim();
      if (q.length < 2) return [];
      const perimetre = ctx.perimetre;
      const classes = new Map(ctx.db.classes.map((c) => [c.id, c]));
      const inscriptions = new Map(ctx.db.inscriptions.filter((i) => i.active).map((i) => [i.eleveId, i.classeId]));
      const res: ResultatRecherche[] = [];

      if (ctx.peutSurCycle('eleves', 'consulter', perimetre[0] ?? 'primaire') || perimetre.some((c) => ctx.peutSurCycle('eleves', 'consulter', c))) {
        for (const e of ctx.db.eleves) {
          const classe = classes.get(inscriptions.get(e.id) ?? '');
          if (classe && !perimetre.includes(classe.cycle)) continue;
          if (!ctx.peutSurCycle('eleves', 'consulter', classe?.cycle ?? perimetre[0] ?? 'primaire')) continue;
          if (contientTexte(`${e.prenom} ${e.nom} ${e.matricule}`, q)) {
            res.push({ id: e.id, titre: `${e.prenom} ${e.nom}`, detail: `${e.matricule} · ${classe?.nom ?? 'sans classe'}`, lien: `/${classe?.cycle ?? 'global'}/eleves/${e.id}`, icone: 'eleves' });
            if (res.length >= 8) break;
          }
        }
        let familles = 0;
        for (const r of ctx.db.responsables) {
          if (familles >= 4) break;
          if (contientTexte(`${r.prenom} ${r.nom} ${r.telephone.replace(/\s/g, '')}`, q)) {
            const enfant = ctx.db.eleves.find((e) => e.responsables.some((l) => l.responsableId === r.id));
            if (!enfant) continue;
            const classe = classes.get(inscriptions.get(enfant.id) ?? '');
            if (classe && !perimetre.includes(classe.cycle)) continue;
            res.push({ id: r.id, titre: `${r.prenom} ${r.nom}`, detail: `Famille de ${enfant.prenom} ${enfant.nom}`, lien: `/${classe?.cycle ?? 'global'}/eleves/${enfant.id}`, icone: 'telephone' });
            familles++;
          }
        }
      }
      for (const c of ctx.db.classes) {
        if (!perimetre.includes(c.cycle)) continue;
        if (contientTexte(c.nom, q)) res.push({ id: c.id, titre: c.nom, detail: 'Classe', lien: `/${c.cycle}/classes/${c.id}`, icone: 'classes' });
      }
      return res.slice(0, 14);
    },
  },
];
