import { Injectable } from '@angular/core';
import { del, get, set } from 'idb-keyval';
import { Db } from '../../util-modeles/db';

const CLE = 'kalanblown.db.v1';
const URL_SEED = 'assets/mock/kalanblown-db.json';

/**
 * Base de données simulée : le JSON de démonstration est chargé au premier lancement (fetch, jamais importé),
 * puis toutes les modifications sont persistées dans IndexedDB (export / import / réinitialisation possibles).
 */
@Injectable({ providedIn: 'root' })
export class MockDb {
  private donnees: Db | null = null;
  private minuteur: ReturnType<typeof setTimeout> | null = null;

  get db(): Db {
    if (!this.donnees) throw new Error('Base simulée non initialisée');
    return this.donnees;
  }

  get prete(): boolean {
    return this.donnees !== null;
  }

  async initialiser(): Promise<void> {
    if (this.donnees) return;
    let stockee: Db | undefined;
    try {
      stockee = await get<Db>(CLE);
    } catch {
      stockee = undefined; // IndexedDB indisponible (navigation privée…) : on repart du seed
    }
    this.donnees = stockee ?? (await this.chargerSeed());
  }

  private async chargerSeed(): Promise<Db> {
    const r = await fetch(URL_SEED);
    if (!r.ok) throw new Error(`Données de démonstration introuvables (${r.status})`);
    return (await r.json()) as Db;
  }

  /** Programme l'écriture dans IndexedDB (regroupée à 300 ms). */
  persister(): void {
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => void this.ecrire(), 300);
  }

  async ecrire(): Promise<void> {
    if (!this.donnees) return;
    try {
      await set(CLE, this.donnees);
    } catch {
      /* quota ou mode privé : la session continue en mémoire */
    }
  }

  async reinitialiser(): Promise<void> {
    this.donnees = await this.chargerSeed();
    try {
      await del(CLE);
    } catch {
      /* ignoré */
    }
    await this.ecrire();
  }

  exporter(): string {
    return JSON.stringify(this.db);
  }

  async importer(json: string): Promise<void> {
    const d = JSON.parse(json) as Db;
    if (!d || typeof d !== 'object' || !Array.isArray(d.eleves) || !Array.isArray(d.classes)) throw new Error('Fichier de données invalide');
    this.donnees = d;
    await this.ecrire();
  }
}
