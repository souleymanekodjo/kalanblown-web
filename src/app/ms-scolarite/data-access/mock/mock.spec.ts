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

  const appeler = (methode: 'GET' | 'POST' | 'PUT', url: string, token: string | null, body?: unknown) => executer(db, { methode, url, body, token });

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
});
