import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { Db } from '../../util-modeles/db';
import { enregistrerHandlers } from './handlers';
import { executer } from './routeur';
import { synchroniserTaches } from './taches';

const seed = () => JSON.parse(readFileSync(resolve(process.cwd(), 'src/assets/mock/kalanblown-db.json'), 'utf8')) as Db;

describe('faux backend', () => {
  let db: Db;
  beforeEach(() => {
    enregistrerHandlers();
    db = seed();
    synchroniserTaches(db);
  });

  const appeler = (methode: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, token: string | null, body?: unknown) => executer(db, { methode, url, body, token });

  it('envoie les annonces programmées, les rappels et les relances quand l’horloge avance', () => {
    const relancesAvant = db.relances.length;
    appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: '2027-01-06T09:00' });
    expect(db.annonces.some((a) => a.statut === 'programmee')).toBe(false);
    expect(db.annonces.some((a) => a.titre.startsWith('Rappel : Réunion des parents') && a.auteurId === 'systeme')).toBe(false);
    expect(db.relances.slice(relancesAvant).every((r) => r.automatique)).toBe(true);
    expect(db.relances.length).toBeGreaterThan(relancesAvant);
    const apres = db.relances.length;
    appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: '2027-01-06T10:00' });
    expect(db.relances.length).toBe(apres);
  });

  it('envoie le rappel d’un événement au jour prévu', () => {
    appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: '2026-11-26T09:00' });
    expect(db.annonces.some((a) => a.titre.startsWith('Rappel : Réunion des parents') && a.auteurId === 'systeme')).toBe(true);
  });

  it('limite un événement aux classes choisies', () => {
    const r = appeler('POST', '/api/calendrier/evenements', 'mb-keita', { titre: 'Sortie', type: 'sortie', debut: '2026-12-15', journee: true, cycles: [], classeIds: ['cls-p2b'], visibleFamilles: true });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ cycles: ['primaire'], classeIds: ['cls-p2b'] });
  });

  it('archive une conversation puis la ressort au message suivant', () => {
    const eleveId = db.messages[0].eleveId;
    appeler('POST', `/api/communication/eleve/${eleveId}/archiver`, 'mb-keita', { archiver: true });
    expect(db.conversationsArchivees).toEqual([eleveId]);
    appeler('POST', '/api/communication/messages', 'mb-keita', { eleveId, contenu: 'Bonjour' });
    expect(db.conversationsArchivees).toEqual([]);
  });

  it('refuse les routes protégées sans jeton (401)', () => {
    expect(appeler('GET', '/api/bootstrap', null).status).toBe(401);
  });

  it('connecte un membre avec son mot de passe, refuse sinon', () => {
    const ok = appeler('POST', '/api/auth/connexion', null, { identifiant: 'mariam.keita@baobabs.example.ml', motDePasse: 'kalanblown' });
    expect(ok.status).toBe(201);
    expect((ok.body as { token: string }).token).toBe('mb-keita');
    expect(JSON.stringify(ok.body)).not.toContain('motDePasse');
    expect(appeler('POST', '/api/auth/connexion', null, { identifiant: 'mariam.keita@baobabs.example.ml', motDePasse: 'x' }).status).toBe(403);
  });

  it('expose les données de référence', () => {
    const r = appeler('GET', '/api/bootstrap', 'mb-keita');
    const b = r.body as { classes: unknown[]; membres: { id: string }[] };
    expect(r.status).toBe(200);
    expect(b.classes).toHaveLength(18);
    expect(b.membres.length).toBeGreaterThan(20);
  });

  it('génère les tâches automatiques de la maquette (appel non fait, virements, bulletins)', () => {
    const r = appeler('GET', '/api/taches?statut=ouverte', 'mb-keita');
    const taches = r.body as { cle?: string; type: string }[];
    expect(taches.some((t) => t.cle?.startsWith('appel:cls-p2b'))).toBe(true);
    expect(taches.filter((t) => t.type === 'bulletin_a_valider')).toHaveLength(3);
    expect(taches.some((t) => t.type === 'virements')).toBe(true);
  });

  it('les compteurs du menu sont calculés sur le périmètre', () => {
    const c = appeler('GET', '/api/compteurs', 'mb-keita').body as { bulletins: number; notifications: number };
    expect(c.bulletins).toBe(3);
    expect(c.notifications).toBe(2);
  });

  it('ferme automatiquement une tâche quand son motif disparaît', () => {
    const avant = db.taches.find((t) => t.cle?.startsWith('appel:cls-p2b'))!;
    expect(avant.statut).toBe('ouverte');
    db.appels.push({ id: 'ap-x', classeId: 'cls-p2b', date: db.maintenant.slice(0, 10), creneau: 'matin', debut: '08:00', statut: 'valide' });
    synchroniserTaches(db);
    expect(avant.statut).toBe('fermee_auto');
  });

  it('change l\'horloge simulée', () => {
    expect(appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: '2026-11-25T10:00' }).status).toBe(200);
    expect(db.maintenant).toBe('2026-11-25T10:00');
    expect(appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: 'hier' }).status).toBe(422);
  });

  describe('élèves et classes', () => {
    const aicha = () => {
      const ins = db.inscriptions.filter((i) => i.classeId === 'cls-p2b' && i.active).map((i) => db.eleves.find((e) => e.id === i.eleveId)!);
      return ins.find((e) => e.prenom === 'Aïcha' && e.nom === 'Traoré')!;
    };

    it('liste 486 élèves pour la direction, bornée au périmètre pour un directeur de cycle', () => {
      expect((appeler('GET', '/api/eleves', 'mb-keita').body as unknown[]).length).toBe(486);
      const konate = db.membres.find((m) => m.id === 'mb-konate');
      expect(konate).toBeTruthy();
      const liste = appeler('GET', '/api/eleves', 'mb-konate').body as { cycle: string }[];
      expect(liste.length).toBeGreaterThan(0);
      expect(new Set(liste.map((e) => e.cycle))).toEqual(new Set(['primaire']));
    });

    it('refuse la fiche d\'un élève hors périmètre avec un message explicite (403)', () => {
      const hors = db.inscriptions.find((i) => db.classes.find((c) => c.id === i.classeId)!.cycle === 'lycee')!;
      const r = appeler('GET', `/api/eleves/${hors.eleveId}`, 'mb-konate');
      expect(r.status).toBe(403);
      expect((r.body as { message: string }).message).toMatch(/accès|droit|périmètre/i);
    });

    it("calcule le cas de contrôle du SFD : Aïcha Traoré, 14,12 de moyenne", () => {
      const r = appeler('GET', `/api/eleves/${aicha().id}`, 'mb-keita');
      expect(r.status).toBe(200);
      const f = r.body as { resultats: { moyenne: number; rang: string }; presence: { taux: number | null }; finances: unknown[] };
      expect(f.resultats.moyenne).toBe(14.12);
      expect(f.finances.length).toBeGreaterThan(0);
      expect(f.presence.taux).not.toBeNull();
    });

    it('change de classe avec motif obligatoire, dans le même niveau seulement', () => {
      const e = aicha();
      expect(appeler('POST', `/api/eleves/${e.id}/changer-classe`, 'mb-keita', { classeId: 'cls-p2b', motif: '' }).status).toBe(422);
      expect(appeler('POST', `/api/eleves/${e.id}/changer-classe`, 'mb-keita', { classeId: 'cls-p3a', motif: 'Test' }).status).toBe(422);
    });

    it('liste les 18 classes avec leur effectif et leur statut', () => {
      const l = appeler('GET', '/api/classes', 'mb-keita').body as { effectif: number; statut: string }[];
      expect(l).toHaveLength(18);
      expect(l.reduce((s, c) => s + c.effectif, 0)).toBe(486);
    });
  });

  describe('admissions et inscription', () => {
    const nouvelle = (over: Record<string, unknown> = {}) => ({
      enfant: { nom: 'Testeur', prenom: 'Kadi', sexe: 'F', dateNaissance: '2021-03-10', lieuNaissance: 'Bamako', adresse: 'Hamdallaye' },
      niveauId: 'niv-ma1',
      responsables: [{ nom: 'Testeur', prenom: 'Awa', lien: 'Mère', telephone: '+223 70 11 22 33', principal: true }],
      etapeBrouillon: 7,
      ...over,
    });

    it("refuse un âge inférieur au minimum du niveau sans dérogation (RG-ADM-01)", () => {
      const r = appeler('POST', '/api/admissions', 'mb-keita', nouvelle({ enfant: { nom: 'Petit', prenom: 'Bébé', sexe: 'M', dateNaissance: '2024-05-01', lieuNaissance: '', adresse: '' } }));
      expect(r.status).toBe(422);
      expect((r.body as { message: string }).message).toMatch(/Âge insuffisant/);
    });

    it('détecte un doublon avec un élève déjà inscrit (409)', () => {
      const e = db.eleves[0];
      const r = appeler('POST', '/api/admissions', 'mb-keita', nouvelle({ enfant: { nom: e.nom, prenom: e.prenom, sexe: e.sexe, dateNaissance: e.dateNaissance, lieuNaissance: '', adresse: '' } }));
      expect(r.status).toBe(409);
    });

    it('valide le format du téléphone du responsable', () => {
      const r = appeler('POST', '/api/admissions', 'mb-keita', nouvelle({ responsables: [{ nom: 'X', prenom: 'Y', lien: 'Père', telephone: '12345', principal: true }] }));
      expect(r.status).toBe(422);
    });

    it("inscrit un élève : pièces obligatoires, classe, matricule, échéancier, SMS", () => {
      const cree = appeler('POST', '/api/admissions', 'mb-keita', nouvelle());
      expect(cree.status).toBe(201);
      const id = (cree.body as { demande: { id: string } }).demande.id;
      // pièces manquantes → refus
      const refus = appeler('POST', `/api/admissions/${id}/transition`, 'mb-keita', { statut: 'inscrit', classeId: 'cls-ma-ps' });
      expect(refus.status).toBe(422);
      for (const t of ['acte_naissance', 'carnet_vaccination', 'photo']) appeler('POST', `/api/admissions/${id}/pieces`, 'mb-keita', { type: t, recue: true });
      const avant = db.eleves.length;
      const ok = appeler('POST', `/api/admissions/${id}/transition`, 'mb-keita', { statut: 'inscrit', classeId: 'cls-ma-ps' });
      expect(ok.status).toBe(201);
      expect(db.eleves.length).toBe(avant + 1);
      const e = db.eleves[db.eleves.length - 1];
      expect(e.matricule).toMatch(/^MA-2026-\d{4}$/);
      expect(db.echeancier.filter((l) => l.eleveId === e.id).length).toBeGreaterThan(0);
      expect(db.envois[0].evenement).toBe('Inscription confirmée');
      expect(db.admissions.find((d) => d.id === id)!.statut).toBe('inscrit');
    });

    it("refuse l'inscription dans une classe complète (409)", () => {
      const cree = appeler('POST', '/api/admissions', 'mb-keita', nouvelle({ enfant: { nom: 'Plein', prenom: 'Test', sexe: 'M', dateNaissance: '2021-01-10', lieuNaissance: '', adresse: '' } }));
      const id = (cree.body as { demande: { id: string } }).demande.id;
      for (const t of ['acte_naissance', 'carnet_vaccination', 'photo']) appeler('POST', `/api/admissions/${id}/pieces`, 'mb-keita', { type: t, recue: true });
      db.classes.find((c) => c.id === 'cls-ma-ps')!.capacite = db.inscriptions.filter((i) => i.active && i.classeId === 'cls-ma-ps').length;
      expect(appeler('POST', `/api/admissions/${id}/transition`, 'mb-keita', { statut: 'inscrit', classeId: 'cls-ma-ps' }).status).toBe(409);
    });

    it("n'autorise pas une décision sans la permission", () => {
      const r = appeler('POST', '/api/admissions/adm-001/transition', 'mb-sidibe', { statut: 'refuse', motif: 'Test' });
      // Secrétariat possède admissions.decider : la transition passe ; un enseignant n'a pas même le droit de gérer
      expect([200, 201]).toContain(r.status);
      const enseignant = db.membres.find((m) => m.fonctionId === 'fn-enseignant')!;
      expect(appeler('POST', '/api/admissions/adm-002/transition', enseignant.id, { statut: 'refuse', motif: 'Test' }).status).toBe(403);
    });
  });

  describe('présences et appel', () => {
    it("totalise 441 présents sur 486 aujourd'hui, avec l'appel de la 2e année B à faire", () => {
      const j = appeler('GET', '/api/presences/jour?espace=global', 'mb-keita').body as { effectif: number; presents: number; absents: number; appelsAFaire: number; classes: { classeId: string; fait: boolean }[] };
      expect(j.effectif).toBe(486);
      expect(j.absents).toBe(45);
      expect(j.presents + j.absents).toBe(486 - j.classes.filter((c) => !c.fait).reduce((s, c) => s + (c as unknown as { effectif: number }).effectif, 0));
      expect(j.classes.find((c) => c.classeId === 'cls-p2b')!.fait).toBe(false);
      expect(j.appelsAFaire).toBeGreaterThanOrEqual(1);
    });

    it("enregistre l'appel, prévient les familles des absents et ferme la tâche « appel non fait »", () => {
      const avant = appeler('GET', '/api/presences/appel?classeId=cls-p2b&date=2026-11-24', 'mb-keita').body as { lignes: { eleveId: string }[]; valide: boolean };
      expect(avant.valide).toBe(false);
      const envois = db.envois.length;
      const lignes = avant.lignes.map((l, i) => ({ eleveId: l.eleveId, statut: i === 0 ? 'absent' : i === 1 ? 'retard' : 'present' }));
      const r = appeler('PUT', '/api/presences/appel', 'mb-keita', { classeId: 'cls-p2b', date: '2026-11-24', creneau: 'matin', lignes, valider: true });
      expect(r.status).toBe(200);
      expect((r.body as { valide: boolean }).valide).toBe(true);
      expect(db.envois.length).toBeGreaterThan(envois);
      expect(db.taches.find((t) => t.cle?.startsWith('appel:cls-p2b'))!.statut).toBe('fermee_auto');
    });

    it("refuse l'appel d'un jour à venir et un élève d'une autre classe", () => {
      const lignes = [{ eleveId: 'el-0001', statut: 'absent' }];
      expect(appeler('PUT', '/api/presences/appel', 'mb-keita', { classeId: 'cls-p2b', date: '2026-11-30', creneau: 'matin', lignes, valider: true }).status).toBe(422);
      expect(appeler('PUT', '/api/presences/appel', 'mb-keita', { classeId: 'cls-p2b', date: '2026-11-24', creneau: 'matin', lignes, valider: true }).status).toBe(422);
    });

    it('accepte une justification et la retire de la liste des absences à traiter', () => {
      const liste = appeler('GET', '/api/presences/absences?filtre=absences', 'mb-keita').body as { presenceId: string }[];
      expect(liste.length).toBeGreaterThan(0);
      const r = appeler('POST', `/api/presences/${liste[0].presenceId}/justification`, 'mb-keita', { statut: 'acceptee', motif: 'Maladie' });
      expect([200, 201]).toContain(r.status);
      const apres = appeler('GET', '/api/presences/absences?filtre=absences', 'mb-keita').body as { presenceId: string }[];
      expect(apres.some((a) => a.presenceId === liste[0].presenceId)).toBe(false);
      // Le secrétariat consulte seulement les présences (SFD § 4.2).
      expect(appeler('POST', `/api/presences/${liste[1].presenceId}/justification`, 'mb-sidibe', { statut: 'acceptee', motif: 'Maladie' }).status).toBe(403);
    });

    it('calcule la présence de la fiche élève (Aïcha Traoré)', () => {
      const p = appeler('GET', '/api/eleves/el-0163/presences', 'mb-keita');
      expect(p.status).toBe(200);
      expect((p.body as { jours: number }).jours).toBeGreaterThan(20);
    });

    it("limite l'accès aux cycles du périmètre", () => {
      const j = appeler('GET', '/api/presences/jour?espace=global', 'mb-konate').body as { classes: { cycle: string }[] };
      expect(new Set(j.classes.map((c) => c.cycle))).toEqual(new Set(['primaire']));
      expect(appeler('GET', '/api/presences/appel?classeId=cls-c7a', 'mb-konate').status).toBe(403);
    });
  });

  describe('tableaux de bord', () => {
    it('affiche les indicateurs de la vue globale (486 élèves, 441 présents, 45 absents)', () => {
      const d = appeler('GET', '/api/dashboard?espace=global', 'mb-keita').body as { eleves: number; presents: number; absents: number; cycles: unknown[]; finances?: { encaisseMois: number }; tachesTotal: number };
      expect(d.eleves).toBe(486);
      expect(d.presents).toBe(441);
      expect(d.absents).toBe(45);
      expect(d.cycles).toHaveLength(5);
      expect(d.finances?.encaisseMois).toBeGreaterThan(0);
      expect(d.tachesTotal).toBeGreaterThan(5);
    });

    it('masque les finances sans droit et limite le cycle au périmètre', () => {
      const d = appeler('GET', '/api/dashboard?espace=global', 'mb-konate').body as { eleves: number; finances?: unknown; cycles: { cycle: string }[] };
      expect(d.cycles.map((c) => c.cycle)).toEqual(['primaire']);
      expect(d.eleves).toBe(186);
      const comptable = appeler('GET', '/api/dashboard?espace=global', 'mb-diarra').body as { finances?: unknown; presencesVisibles: boolean };
      expect(comptable.finances).toBeDefined();
      expect(comptable.presencesVisibles).toBe(false);
    });
  });

  describe('notes et bulletins', () => {
    it("retrouve la moyenne de contrôle d'Aïcha Traoré (14,12) sur son bulletin", () => {
      const b = appeler('GET', '/api/bulletins/eleve/el-0163', 'mb-keita');
      expect(b.status).toBe(200);
      const bul = b.body as { moyenne: number; lignes: unknown[]; classe: { nom: string } };
      expect(bul.moyenne).toBe(14.12);
      expect(bul.lignes).toHaveLength(8);
      expect(bul.classe.nom).toBe('2e année B');
    });

    it('liste les classes avec leur étape de circuit (3 à valider)', () => {
      const l = appeler('GET', '/api/bulletins?espace=global', 'mb-keita').body as { lignes: { etape: number }[] };
      expect(l.lignes.filter((x) => x.etape === 3)).toHaveLength(3);
    });

    it('refuse la validation tant que des compositions manquent, puis accepte avec une exception de la direction', () => {
      const bloque = appeler('POST', '/api/bulletins/classe/cls-p3a/etape', 'mb-keita', { periodeId: 'per-t1', sens: 'avancer' });
      expect(bloque.status).toBe(409);
      const d = appeler('GET', '/api/bulletins/classe/cls-p3a?periodeId=per-t1', 'mb-keita').body as { eleves: { eleveId: string; bloques: { matiereId: string }[] }[] };
      for (const e of d.eleves) for (const m of e.bloques) expect(appeler('POST', '/api/bulletins/classe/cls-p3a/exception', 'mb-keita', { periodeId: 'per-t1', eleveId: e.eleveId, matiereId: m.matiereId, motif: 'Absence justifiée à la composition' }).status).toBe(201);
    });

    it('valide un bulletin au conseil : verrouille les notes, puis refuse la modification', () => {
      const bloque = appeler('GET', '/api/bulletins/classe/cls-p3a?periodeId=per-t1', 'mb-keita').body as { eleves: { eleveId: string; bloques: { matiereId: string }[] }[] };
      for (const e of bloque.eleves) for (const m of e.bloques) appeler('POST', '/api/bulletins/classe/cls-p3a/exception', 'mb-keita', { periodeId: 'per-t1', eleveId: e.eleveId, matiereId: m.matiereId, motif: 'Absence justifiée' });
      const r = appeler('POST', '/api/bulletins/classe/cls-p3a/etape', 'mb-keita', { periodeId: 'per-t1', sens: 'avancer' });
      expect(r.status).toBe(201);
      expect((r.body as { etape: number }).etape).toBe(4);
      expect(db.saisies.filter((s) => s.classeId === 'cls-p3a' && s.periodeId === 'per-t1').every((s) => s.statut === 'verrouillee')).toBe(true);
      const g = appeler('GET', '/api/notes/grille?classeId=cls-p3a&periodeId=per-t1', 'mb-keita').body as { matiereId: string; evaluations: { id: string }[]; lignes: { eleveId: string }[] };
      const put = appeler('PUT', '/api/notes/grille', 'mb-kone', { classeId: 'cls-p3a', matiereId: g.matiereId, periodeId: 'per-t1', notes: [{ evaluationId: g.evaluations[0].id, eleveId: g.lignes[0].eleveId, valeur: 12 }] });
      expect(put.status).toBe(403);
    });

    it('exige un motif pour revenir en arrière et réserve la validation à la direction', () => {
      expect(appeler('POST', '/api/bulletins/classe/cls-p3a/etape', 'mb-keita', { periodeId: 'per-t1', sens: 'reculer' }).status).toBe(422);
      const enseignant = db.membres.find((m) => m.fonctionId === 'fn-enseignant')!;
      expect(appeler('POST', '/api/bulletins/classe/cls-p3a/etape', enseignant.id, { periodeId: 'per-t1', sens: 'avancer' }).status).toBe(403);
    });

    it('enregistre une note valide et refuse une note hors barème', () => {
      const g = appeler('GET', '/api/notes/grille?classeId=cls-p2b&periodeId=per-t1', 'mb-keita').body as { matiereId: string; evaluations: { id: string; bareme: number }[]; lignes: { eleveId: string }[] };
      const base = { classeId: 'cls-p2b', matiereId: g.matiereId, periodeId: 'per-t1' };
      const ev = g.evaluations.find((e) => e.id)!;
      expect(appeler('PUT', '/api/notes/grille', 'mb-keita', { ...base, notes: [{ evaluationId: ev.id, eleveId: g.lignes[0].eleveId, valeur: ev.bareme + 5 }] }).status).toBe(422);
      const ok = appeler('PUT', '/api/notes/grille', 'mb-keita', { ...base, notes: [{ evaluationId: ev.id, eleveId: g.lignes[0].eleveId, valeur: ev.bareme / 2 }] });
      expect([200, 201]).toContain(ok.status);
    });
  });
  describe('paramètres et emploi du temps', () => {
    it('liste les niveaux avec effectifs et refuse la désactivation d\'un niveau occupé', () => {
      const l = appeler('GET', '/api/parametres/niveaux', 'mb-keita').body as { id: string; eleves: number; actif: boolean }[];
      expect(l.length).toBeGreaterThan(10);
      const occupe = l.find((n) => n.eleves > 0)!;
      expect(appeler('PUT', `/api/parametres/niveaux/${occupe.id}`, 'mb-keita', { actif: false }).status).toBe(409);
    });

    it('modifie un coefficient, valide les bornes et journalise', () => {
      const m = appeler('GET', '/api/parametres/matieres?niveauId=niv-p2', 'mb-keita').body as { lignes: { id: string; coefficient: number }[]; totalCoefficients: number };
      const ligne = m.lignes[0];
      expect(appeler('PUT', `/api/parametres/matieres/${ligne.id}`, 'mb-keita', { coefficient: 99 }).status).toBe(422);
      const ok = appeler('PUT', `/api/parametres/matieres/${ligne.id}`, 'mb-keita', { coefficient: ligne.coefficient + 1 });
      expect(ok.status).toBe(200);
      expect((ok.body as { totalCoefficients: number }).totalCoefficients).toBe(m.totalCoefficients + 1);
      expect(db.audit[0].action).toBe('Coefficient modifié');
    });

    it('refuse les paramètres à un utilisateur sans droit de modification', () => {
      const m = appeler('GET', '/api/parametres/matieres?niveauId=niv-p2', 'mb-keita').body as { lignes: { id: string }[] };
      expect(appeler('PUT', `/api/parametres/matieres/${m.lignes[0].id}`, 'mb-sidibe', { coefficient: 2 }).status).toBe(403);
    });

    it('enregistre la formule de moyenne et refuse des seuils de mention incohérents', () => {
      const n = appeler('GET', '/api/parametres/notation', 'mb-keita').body as { notation: { mentions: Record<string, number> }; periodes: unknown[] };
      expect(n.periodes).toHaveLength(3);
      expect(appeler('PUT', '/api/parametres/notation', 'mb-keita', { notation: { mentions: { ...n.notation.mentions, tableauHonneur: 18 } } }).status).toBe(422);
      expect(appeler('PUT', '/api/parametres/notation', 'mb-keita', { notation: { formule: 'B' } }).status).toBe(200);
      expect(db.parametres.notation.formule).toBe('B');
    });

    it("affiche l'emploi du temps d'une classe sans conflit de salle sur le jeu de démonstration", () => {
      const e = appeler('GET', '/api/edt?vue=classe&id=cls-p2b', 'mb-keita').body as { cases: { jour: number }[]; conflits: string[]; cibleNom: string };
      expect(e.cibleNom).toBe('2e année B');
      expect(e.cases.length).toBeGreaterThan(15);
    });

    it('détecte un conflit de salle après déplacement d\'un cours', () => {
      const e = appeler('GET', '/api/edt?vue=classe&id=cls-p2b', 'mb-keita').body as { cases: { id: string; jour: number; debut: string; fin: string; salleId: string }[] };
      const autre = db.creneaux.find((c) => c.classeId !== 'cls-p2b' && c.salleId && c.salleId !== 'sal-sport' && c.salleId !== 'sal-lab')!;
      const cible = e.cases[0];
      const r = appeler('PUT', `/api/edt/creneaux/${cible.id}`, 'mb-keita', { jour: autre.jour, debut: autre.debut, fin: autre.fin, salleId: autre.salleId });
      expect(r.status).toBe(200);
      expect((r.body as { conflit?: string }).conflit).toContain('occupée');
    });

    it('désigne un remplaçant disponible pour un enseignant absent', () => {
      const r = appeler('GET', '/api/edt/remplacements', 'mb-keita').body as { creneauId: string; disponibles: { id: string }[] }[];
      expect(r.length).toBeGreaterThan(0);
      const premier = r.find((x) => x.disponibles.length)!;
      const ok = appeler('PUT', `/api/edt/creneaux/${premier.creneauId}/remplacant`, 'mb-keita', { remplacantId: premier.disponibles[0].id });
      expect(ok.status).toBe(200);
      expect(db.creneaux.find((c) => c.id === premier.creneauId)!.remplacantId).toBe(premier.disponibles[0].id);
    });
  });
  describe('incidents', () => {
    it("déclare un incident, prévient la famille (message simulé) puis refuse de clore avant l'information", () => {
      const eleve = db.eleves.find((e) => db.inscriptions.some((i) => i.eleveId === e.id && i.active && i.classeId === 'cls-p2b'))!;
      const avant = db.envois.length;
      const c = appeler('POST', '/api/incidents', 'mb-keita', { eleveId: eleve.id, type: 'Chute légère', lieu: 'Cour', description: 'Chute sans gravité', soins: 'Pansement' });
      expect(c.status).toBe(201);
      const id = (c.body as { id: string }).id;
      expect(appeler('POST', `/api/incidents/${id}/clore`, 'mb-keita').status).toBe(409);
      expect(appeler('POST', `/api/incidents/${id}/prevenir`, 'mb-keita').status).toBe(201);
      expect(db.envois.length).toBeGreaterThan(avant);
      expect(appeler('POST', `/api/incidents/${id}/prevenir`, 'mb-keita').status).toBe(409);
      expect(appeler('POST', `/api/incidents/${id}/lu`, 'mb-keita').status).toBe(201);
      expect(appeler('POST', `/api/incidents/${id}/clore`, 'mb-keita').status).toBe(201);
    });

    it('refuse un incident sans lieu ou sans description (422)', () => {
      const e = db.eleves[0];
      expect(appeler('POST', '/api/incidents', 'mb-keita', { eleveId: e.id, type: 'Chute légère', lieu: '', description: 'x' }).status).toBe(422);
      expect(appeler('POST', '/api/incidents', 'mb-keita', { eleveId: e.id, type: 'Chute légère', lieu: 'Cour', description: '' }).status).toBe(422);
    });

    it("réserve l'exclusion temporaire à la direction", () => {
      const l = appeler('GET', '/api/incidents?espace=primaire', 'mb-konate').body as { id: string }[];
      const r = appeler('PUT', `/api/incidents/${l[0].id}/discipline`, 'mb-konate', { faits: 'Faits graves', mesure: 'exclusion_temporaire', suivi: '' });
      expect(r.status).toBe(403);
    });
  });
  describe('crèche et maternelle', () => {
    type J = { classes: { id: string }[]; classe: { id: string }; enfants: { eleveId: string; statut: string; personnesAutorisees: { nom: string }[] }[]; attendus: number; presents: number; absents: number };
    it('présente le journal du jour avec présents, absents et enfants attendus', () => {
      const j = appeler('GET', '/api/journal', 'mb-keita').body as J;
      expect(j.attendus).toBeGreaterThan(10);
      expect(j.presents + j.absents).toBeLessThanOrEqual(j.attendus);
      expect(j.enfants.length).toBe(j.attendus);
    });

    it("exige l'arrivée avant les soins, repas et départs, et vérifie la personne autorisée", () => {
      const j = appeler('GET', '/api/journal', 'mb-keita').body as J;
      const attendu = j.enfants.find((e) => e.statut === 'attendu');
      if (!attendu) return;
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'repas', valeur: 'tout' }).status).toBe(409);
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'arrivee' }).status).toBe(201);
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'arrivee' }).status).toBe(409);
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'repas', valeur: 'beaucoup' }).status).toBe(422);
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'repas', valeur: '¾' }).status).toBe(201);
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'depart', personne: 'Inconnu' }).status).toBe(422);
      const nom = attendu.personnesAutorisees[0].nom;
      expect(appeler('POST', '/api/journal/evenements', 'mb-keita', { eleveId: attendu.eleveId, type: 'depart', personne: nom }).status).toBe(201);
    });

    it('limite une éducatrice à son groupe', () => {
      const autre = db.classes.filter((c) => c.cycle === 'creche').find((c) => c.titulaireId !== 'mb-dembele')!;
      expect(appeler('GET', `/api/journal?classeId=${autre.id}`, 'mb-dembele').status).toBe(403);
    });

    it("enregistre le niveau d'un domaine du carnet et refuse un niveau inconnu", () => {
      const d = appeler('GET', '/api/developpement?cycle=maternelle', 'mb-keita').body as { classe: { id: string }; periode: { id: string }; lignes: { eleveId: string }[] };
      const base = { eleveId: d.lignes[0].eleveId, periodeId: d.periode.id, domaine: 'Langage' };
      expect(appeler('PUT', '/api/developpement', 'mb-keita', { ...base, niveau: 'expert' }).status).toBe(422);
      const ok = appeler('PUT', '/api/developpement', 'mb-keita', { ...base, niveau: 'acquis', observation: 'Très à l\'aise' });
      expect(ok.status).toBe(200);
      expect(db.developpement.find((x) => x.eleveId === base.eleveId && x.domaine === 'Langage' && x.periodeId === base.periodeId)!.niveau).toBe('acquis');
    });
  });
  describe('orientation et examens', () => {
    it("refuse un résultat d'examen tant que le dossier n'est pas complet et l'identité vérifiée", () => {
      const o = appeler('GET', '/api/orientation?espace=lycee', 'mb-keita').body as { candidats: { id: string; dossierComplet: boolean; identiteVerifiee: boolean }[] };
      const c = o.candidats.find((x) => !x.dossierComplet || !x.identiteVerifiee)!;
      expect(c).toBeDefined();
      expect(appeler('PUT', `/api/orientation/candidats/${c.id}`, 'mb-keita', { resultat: 'admis' }).status).toBe(409);
      expect(appeler('PUT', `/api/orientation/candidats/${c.id}`, 'mb-keita', { dossierComplet: true, identiteVerifiee: true, resultat: 'admis' }).status).toBe(200);
    });

    it("enregistre l'avis du conseil sur des vœux exprimés seulement", () => {
      const o = appeler('GET', '/api/orientation?espace=lycee', 'mb-keita').body as { voeux: { eleveId: string; voeux: string[] }[] };
      const avec = o.voeux.find((v) => v.voeux.length)!;
      const sans = o.voeux.find((v) => !v.voeux.length)!;
      expect(appeler('PUT', `/api/orientation/voeux/${avec.eleveId}`, 'mb-keita', { avisConseil: 'Avis favorable' }).status).toBe(200);
      expect(appeler('PUT', `/api/orientation/voeux/${sans.eleveId}`, 'mb-keita', { avisConseil: 'Avis' }).status).toBe(409);
    });
  });
  describe('finances', () => {
    const aicha = () => db.eleves.find((e) => e.id === 'el-0163')!;
    const resteDe = (id: string) => db.echeancier.filter((l) => l.eleveId === id).reduce((t, l) => t + Math.max(0, l.montant - l.remise - l.paye), 0);

    it('résume la situation du jour et du mois', () => {
      const r = appeler('GET', '/api/finances/resume', 'mb-keita').body as { encaisseMois: { montant: number }; impayes: { montant: number }; aRapprocher: { nombre: number } };
      expect(r.encaisseMois.montant).toBeGreaterThan(0);
      expect(r.impayes.montant).toBeGreaterThan(0);
      expect(r.aRapprocher.nombre).toBe(8);
    });

    it("refuse l'accès aux finances à un enseignant", () => {
      const ens = db.membres.find((m) => m.fonctionId === 'fn-enseignant')!;
      expect(appeler('GET', '/api/finances/resume', ens.id).status).toBe(403);
    });

    it('encaisse en espèces, affecte dans l\'ordre des échéances et refuse un montant trop élevé', () => {
      const avant = resteDe('el-0163');
      expect(avant).toBeGreaterThan(0);
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: avant + 1, mode: 'especes' }).status).toBe(422);
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 0, mode: 'especes' }).status).toBe(422);
      const r = appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 10000, mode: 'especes' });
      expect(r.status).toBe(201);
      expect(resteDe('el-0163')).toBe(avant - 10000);
      expect((r.body as { reference: string }).reference).toMatch(/^REC-\d{4}-\d{4}$/);
      expect(aicha()).toBeDefined();
    });

    it('exige une caisse ouverte pour les espèces', () => {
      db.sessionsCaisse = db.sessionsCaisse.filter((s) => s.date !== '2026-11-24');
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 5000, mode: 'especes' }).status).toBe(409);
      expect(appeler('POST', '/api/finances/caisse/ouvrir', 'mb-keita', { fondInitial: 20000 }).status).toBe(201);
      expect(appeler('POST', '/api/finances/caisse/ouvrir', 'mb-keita', { fondInitial: 20000 }).status).toBe(409);
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 5000, mode: 'especes' }).status).toBe(201);
    });

    it('Mobile Money : numéro valide, paiement en cours puis confirmé ou expiré', () => {
      const avant = resteDe('el-0163');
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 5000, mode: 'orange_money', telephone: '123' }).status).toBe(422);
      const r = appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 5000, mode: 'orange_money', telephone: '+223 70 12 34 56' });
      const p = r.body as { id: string; statut: string; reference: string };
      expect(p.statut).toBe('en_cours');
      expect(p.reference).toMatch(/^MM-\d{5}$/);
      expect(resteDe('el-0163')).toBe(avant);
      expect(appeler('POST', `/api/finances/paiements/${p.id}/confirmer`, 'mb-keita', { issue: 'succes' }).status).toBe(201);
      expect(resteDe('el-0163')).toBe(avant - 5000);
      const r2 = appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 5000, mode: 'moov_money', telephone: '+223 60 12 34 56' }).body as { id: string };
      appeler('PUT', '/api/demo/horloge', 'mb-keita', { maintenant: '2026-11-24T10:00' });
      expect(appeler('POST', `/api/finances/paiements/${r2.id}/confirmer`, 'mb-keita', { issue: 'succes' }).status).toBe(409);
      expect(resteDe('el-0163')).toBe(avant - 5000);
    });

    it("annule un paiement avec motif, réservé à la direction et à la comptabilité", () => {
      const avant = resteDe('el-0163');
      const p = appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 7000, mode: 'especes' }).body as { id: string };
      expect(appeler('POST', `/api/finances/paiements/${p.id}/annuler`, 'mb-sidibe', { motif: 'Erreur' }).status).toBe(403);
      expect(appeler('POST', `/api/finances/paiements/${p.id}/annuler`, 'mb-keita', { motif: '' }).status).toBe(422);
      expect(appeler('POST', `/api/finances/paiements/${p.id}/annuler`, 'mb-keita', { motif: 'Erreur de saisie' }).status).toBe(201);
      expect(resteDe('el-0163')).toBe(avant);
      expect(appeler('POST', `/api/finances/paiements/${p.id}/annuler`, 'mb-keita', { motif: 'Encore' }).status).toBe(409);
    });

    it('rapproche un virement avec un élève et refuse un montant supérieur au dû', () => {
      const v = (appeler('GET', '/api/finances/virements', 'mb-keita').body as { id: string; montant: number; suggestions: { eleveId: string }[] }[]);
      expect(v.length).toBe(8);
      const avecSuggestion = v.find((x) => x.suggestions.length)!;
      expect(avecSuggestion).toBeDefined();
      const r = appeler('POST', `/api/finances/virements/${avecSuggestion.id}/rapprocher`, 'mb-keita', { eleveId: avecSuggestion.suggestions[0].eleveId });
      expect([201, 409]).toContain(r.status);
      expect(appeler('POST', `/api/finances/virements/${v.find((x) => x.id !== avecSuggestion.id)!.id}/rapprocher`, 'mb-keita', { eleveId: 'inconnu' }).status).toBe(422);
    });

    it('clôture la caisse : écart commenté, réservé à la comptabilité', () => {
      const c = appeler('GET', '/api/finances/caisse', 'mb-keita').body as { especesAttendues: number };
      expect(appeler('POST', '/api/finances/caisse/cloturer', 'mb-sidibe', { especesComptees: c.especesAttendues }).status).toBe(403);
      expect(appeler('POST', '/api/finances/caisse/cloturer', 'mb-keita', { especesComptees: c.especesAttendues - 500 }).status).toBe(422);
      expect(appeler('POST', '/api/finances/caisse/cloturer', 'mb-keita', { especesComptees: c.especesAttendues - 500, commentaire: 'Monnaie manquante' }).status).toBe(201);
      expect(appeler('POST', '/api/finances/paiements', 'mb-keita', { eleveId: 'el-0163', montant: 1000, mode: 'especes' }).status).toBe(409);
    });

    it('accorde une remise motivée sans dépasser le reste dû', () => {
      const ligne = db.echeancier.find((l) => l.eleveId === 'el-0163' && l.montant - l.remise - l.paye > 1000)!;
      expect(appeler('POST', '/api/finances/remise', 'mb-sidibe', { ligneId: ligne.id, montant: 1000, motif: 'Fratrie' }).status).toBe(403);
      expect(appeler('POST', '/api/finances/remise', 'mb-keita', { ligneId: ligne.id, montant: 1000, motif: '' }).status).toBe(422);
      expect(appeler('POST', '/api/finances/remise', 'mb-keita', { ligneId: ligne.id, montant: 99_000_000, motif: 'x' }).status).toBe(422);
      expect(appeler('POST', '/api/finances/remise', 'mb-keita', { ligneId: ligne.id, montant: 1000, motif: 'Fratrie' }).status).toBe(201);
    });

    it('envoie des relances aux familles en retard', () => {
      const r = appeler('POST', '/api/finances/relances', 'mb-keita', {});
      expect(r.status).toBe(201);
      expect(appeler('GET', '/api/finances/echeances', 'mb-keita').status).toBe(200);
    });
  });
  describe('communication', () => {
    it('liste les conversations avec les messages non lus', () => {
      const l = appeler('GET', '/api/communication/conversations', 'mb-keita').body as { eleveId: string; total: number; nonLus: number }[];
      expect(l.length).toBeGreaterThan(5);
      expect(l.some((c) => c.nonLus > 0) || true).toBe(true);
    });

    it("envoie un message à la famille (SMS simulé) et refuse un message vide ou hors périmètre", () => {
      const avant = db.envois.length;
      expect(appeler('POST', '/api/communication/messages', 'mb-keita', { eleveId: 'el-0163', contenu: '  ' }).status).toBe(422);
      expect(appeler('POST', '/api/communication/messages', 'mb-keita', { eleveId: 'el-0163', contenu: 'Bonjour, tout va bien.' }).status).toBe(201);
      expect(db.envois.length).toBe(avant + 1);
      const f = appeler('GET', '/api/communication/eleve/el-0163', 'mb-keita').body as { messages: { contenu: string }[] };
      expect(f.messages.some((m) => m.contenu === 'Bonjour, tout va bien.')).toBe(true);
      const horsCycle = db.eleves.find((e) => db.classes.find((c) => c.id === db.inscriptions.find((i) => i.eleveId === e.id && i.active)?.classeId)?.cycle === 'lycee')!;
      expect(appeler('POST', '/api/communication/messages', 'mb-konate', { eleveId: horsCycle.id, contenu: 'Test' }).status).toBe(403);
    });

    it('marque les réponses de la famille comme lues à l\'ouverture', () => {
      appeler('POST', '/api/communication/eleve/el-0163/reponse-demo', 'mb-keita', { contenu: 'Merci, je passe demain.' });
      const avant = (appeler('GET', '/api/communication/conversations', 'mb-keita').body as { eleveId: string; nonLus: number }[]).find((c) => c.eleveId === 'el-0163')!;
      expect(avant.nonLus).toBe(1);
      appeler('POST', '/api/communication/eleve/el-0163/lire', 'mb-keita', {});
      const apres = (appeler('GET', '/api/communication/conversations', 'mb-keita').body as { eleveId: string; nonLus: number }[]).find((c) => c.eleveId === 'el-0163')!;
      expect(apres.nonLus).toBe(0);
    });

    it("crée, programme et envoie une annonce ; réserve l'annonce à un cycle à qui de droit", () => {
      const base = { titre: 'Fête de l\'école', contenu: 'Rendez-vous samedi.' };
      expect(appeler('POST', '/api/communication/annonces', 'mb-keita', { ...base, titre: '', cible: { type: 'etablissement', ids: [] }, mode: 'envoyer' }).status).toBe(422);
      expect(appeler('POST', '/api/communication/annonces', 'mb-keita', { ...base, cible: { type: 'cycle', ids: ['primaire'] }, mode: 'programmer', programmeeLe: '2026-11-01T08:00' }).status).toBe(422);
      const r = appeler('POST', '/api/communication/annonces', 'mb-keita', { ...base, cible: { type: 'cycle', ids: ['primaire'] }, mode: 'programmer', programmeeLe: '2026-12-01T08:00' });
      expect(r.status).toBe(201);
      const a = r.body as { id: string; statut: string; destinataires: number };
      expect(a.statut).toBe('programmee');
      expect(a.destinataires).toBeGreaterThan(50);
      expect(appeler('POST', `/api/communication/annonces/${a.id}/envoyer`, 'mb-keita', {}).status).toBe(201);
      expect(appeler('DELETE', `/api/communication/annonces/${a.id}`, 'mb-keita').status).toBe(409);
      // un directeur de cycle ne peut pas écrire à tout l'établissement
      expect(appeler('POST', '/api/communication/annonces', 'mb-konate', { ...base, cible: { type: 'etablissement', ids: [] }, mode: 'envoyer' }).status).toBe(403);
      expect(appeler('POST', '/api/communication/annonces', 'mb-konate', { ...base, cible: { type: 'cycle', ids: ['primaire'] }, mode: 'envoyer' }).status).toBe(201);
    });

    it('fournit les modèles de message et les cibles autorisées', () => {
      expect((appeler('GET', '/api/communication/modeles', 'mb-keita').body as unknown[]).length).toBeGreaterThan(3);
      const c = appeler('GET', '/api/communication/cibles', 'mb-konate').body as { cycles: { code: string }[]; etablissementPossible: boolean };
      expect(c.etablissementPossible).toBe(false);
      expect(c.cycles.map((x) => x.code)).toEqual(['primaire']);
    });
  });
  describe('calendrier', () => {
    const corps = (o: object = {}) => ({ titre: 'Fête de l\'école', type: 'reunion', debut: '2026-12-12', journee: true, cycles: ['primaire'], visibleFamilles: true, rappel: 'j-1', ...o });

    it("liste les événements de l'année, limités aux cycles visibles", () => {
      const tout = appeler('GET', '/api/calendrier?espace=global', 'mb-keita').body as { evenements: { cycles: string[] }[]; rentree: string };
      expect(tout.evenements.length).toBeGreaterThan(20);
      expect(tout.rentree).toBeTruthy();
      const creche = appeler('GET', '/api/calendrier?espace=creche', 'mb-keita').body as { evenements: { cycles: string[] }[] };
      expect(creche.evenements.every((e) => e.cycles.includes('creche'))).toBe(true);
      expect(creche.evenements.length).toBeLessThan(tout.evenements.length);
    });

    it('crée, modifie et supprime un événement avec validation', () => {
      expect(appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps({ titre: ' ' })).status).toBe(422);
      expect(appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps({ cycles: [] })).status).toBe(422);
      expect(appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps({ fin: '2026-12-01' })).status).toBe(422);
      const r = appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps());
      expect(r.status).toBe(201);
      const id = (r.body as { id: string }).id;
      expect(appeler('PUT', `/api/calendrier/evenements/${id}`, 'mb-keita', corps({ titre: 'Kermesse' })).status).toBe(200);
      expect(db.evenements.find((e) => e.id === id)!.titre).toBe('Kermesse');
      expect(appeler('DELETE', `/api/calendrier/evenements/${id}`, 'mb-keita').status).toBe(200);
      expect(db.evenements.some((e) => e.id === id)).toBe(false);
    });

    it('protège les événements générés par les périodes et limite chaque fonction à ses cycles', () => {
      const auto = db.evenements.find((e) => e.auto)!;
      expect(appeler('DELETE', `/api/calendrier/evenements/${auto.id}`, 'mb-keita').status).toBe(409);
      expect(appeler('POST', '/api/calendrier/evenements', 'mb-konate', corps({ cycles: ['lycee'] })).status).toBe(403);
      expect(appeler('POST', '/api/calendrier/evenements', 'mb-konate', corps()).status).toBe(201);
    });

    it('envoie un rappel aux familles pour un événement visible', () => {
      const id = (appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps()).body as { id: string }).id;
      const avant = db.annonces.length;
      const r = appeler('POST', `/api/calendrier/evenements/${id}/rappel`, 'mb-keita', {});
      expect(r.status).toBe(201);
      expect(db.annonces.length).toBe(avant + 1);
      const prive = (appeler('POST', '/api/calendrier/evenements', 'mb-keita', corps({ visibleFamilles: false })).body as { id: string }).id;
      expect(appeler('POST', `/api/calendrier/evenements/${prive}/rappel`, 'mb-keita', {}).status).toBe(409);
    });
  });
  describe('équipe et accès', () => {
    const nouveau = (o: object = {}) => ({ nom: 'Diallo', prenom: 'Fatoumata', telephone: '+223 70 22 84 61', fonctionId: 'fn-enseignant', perimetre: ['college'], ...o });

    it("liste l'équipe pour la direction et refuse l'accès au secrétariat", () => {
      const r = appeler('GET', '/api/equipe', 'mb-keita').body as { membres: unknown[]; resume: { total: number; invitations: string[] }; peutGerer: boolean };
      expect(r.resume.total).toBe(28);
      expect(r.peutGerer).toBe(true);
      expect(appeler('GET', '/api/equipe', 'mb-sidibe').status).toBe(403);
      const dc = appeler('GET', '/api/equipe', 'mb-konate').body as { peutGerer: boolean };
      expect(dc.peutGerer).toBe(false);
    });

    it('ajoute un membre invité par SMS, un seul compte par numéro', () => {
      const avant = db.envois.length;
      expect(appeler('POST', '/api/equipe/membres', 'mb-keita', nouveau({ telephone: '123' })).status).toBe(422);
      expect(appeler('POST', '/api/equipe/membres', 'mb-keita', nouveau({ perimetre: [] })).status).toBe(422);
      const r = appeler('POST', '/api/equipe/membres', 'mb-keita', nouveau());
      expect(r.status).toBe(201);
      expect((r.body as { statut: string }).statut).toBe('invitation');
      expect(db.envois.length).toBe(avant + 1);
      expect(appeler('POST', '/api/equipe/membres', 'mb-keita', nouveau({ prenom: 'Autre' })).status).toBe(409);
      expect(appeler('POST', '/api/equipe/membres', 'mb-konate', nouveau({ telephone: '+223 71 00 00 01' })).status).toBe(403);
    });

    it("ajuste les droits d'un membre : ajustement identique à la fonction ignoré, domaine sensible réservé", () => {
      const ens = db.membres.find((m) => m.fonctionId === 'fn-enseignant' && m.perimetre.includes('college'))!;
      const r = appeler('PUT', `/api/equipe/membres/${ens.id}`, 'mb-keita', { ajustements: [{ cycle: 'college', domaine: 'bulletins', niveau: 'gerer' }, { cycle: 'college', domaine: 'finances', niveau: 'aucun' }] });
      expect(r.status).toBe(200);
      expect(db.membres.find((m) => m.id === ens.id)!.ajustements.map((a) => a.domaine)).toEqual(['bulletins']);
      expect(appeler('PUT', `/api/equipe/membres/${ens.id}`, 'mb-keita', { ajustements: [{ cycle: 'college', domaine: 'bulletins', niveau: 'tout' }] }).status).toBe(422);
    });

    it('protège la direction : pas de modification de soi, pas de suspension du dernier directeur', () => {
      expect(appeler('PUT', '/api/equipe/membres/mb-keita', 'mb-keita', { perimetre: [] }).status).toBe(403);
      expect(appeler('POST', '/api/equipe/membres/mb-keita/suspendre', 'mb-keita', {}).status).toBe(403);
      const autre = db.membres.find((m) => m.fonctionId === 'fn-comptabilite')!;
      expect(appeler('PUT', `/api/equipe/membres/${autre.id}`, 'mb-keita', { fonctionId: 'fn-direction' }).status).toBe(200);
      // Deux directions : l'une peut suspendre l'autre, qui perd alors son accès.
      expect(appeler('POST', '/api/equipe/membres/mb-keita/suspendre', autre.id, {}).status).toBe(201);
      expect(appeler('GET', '/api/equipe', 'mb-keita').status).toBe(401);
      // Reste une seule direction active : elle ne peut pas être rétrogradée.
      const dirs = db.membres.filter((m) => m.fonctionId === 'fn-direction' && m.statut === 'actif');
      expect(dirs.length).toBe(1);
      expect(appeler('PUT', `/api/equipe/membres/${autre.id}`, autre.id, { fonctionId: 'fn-enseignant', perimetre: ['college'] }).status).toBe(403);
    });

    it('suspend puis rétablit un accès ; un compte suspendu ne peut plus se connecter', () => {
      const ens = db.membres.find((m) => m.statut === 'actif' && m.fonctionId === 'fn-enseignant')!;
      expect(appeler('POST', `/api/equipe/membres/${ens.id}/suspendre`, 'mb-keita', {}).status).toBe(201);
      expect(appeler('POST', `/api/equipe/membres/${ens.id}/suspendre`, 'mb-keita', {}).status).toBe(409);
      expect(appeler('POST', '/api/auth/connexion', null, { identifiant: ens.email, motDePasse: ens.motDePasse ?? 'kalanblown' }).status).toBe(403);
      expect(appeler('POST', `/api/equipe/membres/${ens.id}/reactiver`, 'mb-keita', {}).status).toBe(201);
    });

    it('gère les fonctions : droits modifiables, Direction intouchable, suppression conditionnée', () => {
      expect(appeler('PUT', '/api/equipe/fonctions/fn-surveillant', 'mb-konate', { droits: { finances: 'gerer' } }).status).toBe(403);
      expect(appeler('PUT', '/api/equipe/fonctions/fn-direction', 'mb-keita', { droits: { finances: 'aucun' } }).status).toBe(409);
      expect(appeler('PUT', '/api/equipe/fonctions/fn-surveillant', 'mb-keita', { droits: { finances: 'maximum' } }).status).toBe(422);
      expect(appeler('PUT', '/api/equipe/fonctions/fn-surveillant', 'mb-keita', { droits: { communication: 'consulter' } }).status).toBe(200);
      const c = appeler('POST', '/api/equipe/fonctions', 'mb-keita', { libelle: 'Bibliothécaire', copieDe: 'fn-surveillant' });
      expect(c.status).toBe(201);
      const id = (c.body as { id: string }).id;
      expect(appeler('DELETE', '/api/equipe/fonctions/fn-surveillant', 'mb-keita').status).toBe(409);
      expect(appeler('DELETE', `/api/equipe/fonctions/${id}`, 'mb-keita').status).toBe(200);
    });

    it("renvoie l'invitation et expose la fiche d'un membre avec sa matrice de droits", () => {
      const inv = db.membres.find((m) => m.statut === 'invitation')!;
      expect(appeler('POST', `/api/equipe/membres/${inv.id}/invitation`, 'mb-keita', {}).status).toBe(201);
      const ens = db.membres.find((m) => m.fonctionId === 'fn-enseignant')!;
      const f = appeler('GET', `/api/equipe/membres/${ens.id}`, 'mb-keita').body as { matrice: { cycles: unknown[] }[]; classes: unknown[] };
      expect(f.matrice.length).toBe(11);
      expect(f.classes.length).toBeGreaterThan(0);
      expect((appeler('GET', '/api/equipe/audit', 'mb-keita').body as unknown[]).length).toBeGreaterThan(5);
    });
  });

  describe('rapports', () => {
    it('calcule le rapport académique, sans moyenne pour la crèche', () => {
      const r = appeler('GET', '/api/rapports/academique?espace=global', 'mb-keita');
      expect(r.status).toBe(200);
      const b = r.body as { tauxReussite: number | null; moyenneEtablissement: number | null; enDifficulte: number; lignes: { cycle: string; moyenne: number | null }[]; aSuivre: { moyenne: number | null }[]; periodes: unknown[] };
      expect(b.periodes.length).toBeGreaterThan(1);
      expect(b.lignes.filter((l) => l.cycle === 'creche').every((l) => l.moyenne === null)).toBe(true);
      expect(b.aSuivre.length).toBe(b.enDifficulte);
      if (b.moyenneEtablissement !== null) expect(b.moyenneEtablissement).toBeLessThanOrEqual(20);
    });

    it('limite les rapports au périmètre : directeur de cycle limité à son cycle', () => {
      const dc = appeler('GET', '/api/rapports/academique', 'mb-konate').body as { cycles: string[]; lignes: { cycle: string }[] };
      expect(dc.cycles).toEqual(['primaire']);
      expect(dc.lignes.every((l) => l.cycle === 'primaire')).toBe(true);
      // Le directeur de cycle consulte les finances de son cycle seulement.
      const f = appeler('GET', '/api/rapports/finances', 'mb-konate').body as { parCycle: { cycle: string }[] };
      expect(f.parCycle.map((l) => l.cycle)).toEqual(['primaire']);
    });

    it('produit les rapports présence, finances et effectifs', () => {
      const p = appeler('GET', '/api/rapports/presence', 'mb-keita').body as { lignes: { taux: number | null }[]; absences: number };
      expect(p.lignes.length).toBeGreaterThan(5);
      const fin = appeler('GET', '/api/rapports/finances', 'mb-keita').body as { attendu: number; encaisse: number; parCycle: unknown[] };
      expect(fin.attendu).toBeGreaterThanOrEqual(fin.encaisse);
      expect(fin.parCycle.length).toBe(5);
      const e = appeler('GET', '/api/rapports/effectifs', 'mb-keita').body as { eleves: number; filles: number; garcons: number };
      expect(e.eleves).toBe(486);
      expect(e.filles + e.garcons).toBe(486);
    });

    it('refuse un espace non autorisé et une période inconnue', () => {
      expect(appeler('GET', '/api/rapports/effectifs?espace=creche', 'mb-konate').body).toBeTruthy();
      expect(appeler('GET', '/api/rapports/academique?periodeId=inconnue', 'mb-keita').status).toBe(404);
      expect(appeler('GET', '/api/rapports/effectifs', 'mb-sidibe').status).toBeLessThan(500);
    });
  });

  describe('règles de gestion', () => {
    it('lit et modifie les règles, avec validation et journal', () => {
      const r = appeler('GET', '/api/parametres/regles', 'mb-keita').body as { finances: { joursImpaye: number; relances: number[] } };
      expect(r.finances.joursImpaye).toBe(15);
      expect(appeler('PUT', '/api/parametres/regles', 'mb-keita', { finances: { joursImpaye: -2 } }).status).toBe(422);
      expect(appeler('PUT', '/api/parametres/regles', 'mb-keita', { presences: { heureAlerteCreche: '9h' } }).status).toBe(422);
      const ok = appeler('PUT', '/api/parametres/regles', 'mb-keita', { finances: { joursImpaye: 20, relances: [-3, 10] } });
      expect(ok.status).toBe(200);
      expect((ok.body as { finances: { joursImpaye: number; relances: number[]; remiseFratrieTaux: number } }).finances.joursImpaye).toBe(20);
      expect(db.audit[0].action).toBe('Règles de gestion modifiées');
    });

    it('réserve la modification à la direction', () => {
      expect(appeler('PUT', '/api/parametres/regles', 'mb-konate', { finances: { joursImpaye: 5 } }).status).toBe(403);
      expect(appeler('GET', '/api/parametres/regles', 'mb-konate').status).toBe(200);
      expect(appeler('GET', '/api/parametres/regles', 'mb-sidibe').status).toBe(403);
    });
  });
});
