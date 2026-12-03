import { Injectable, computed, inject, signal } from '@angular/core';
import { ElevesApi } from '../api/eleves-api';
import { FicheEleveDto } from '../../util-modeles/dto';

/** Fiche de l'élève ouverte : partagée par les onglets du dossier. */
@Injectable({ providedIn: 'root' })
export class FicheEleve {
  private readonly api = inject(ElevesApi);
  readonly fiche = signal<FicheEleveDto | null>(null);
  readonly chargement = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly eleve = computed(() => this.fiche()?.eleve ?? null);
  readonly classe = computed(() => this.fiche()?.classe ?? null);

  charger(id: string): void {
    if (this.fiche()?.eleve.id !== id) this.fiche.set(null);
    this.chargement.set(true);
    this.erreur.set(null);
    this.api.fiche(id).subscribe({
      next: (f) => {
        this.fiche.set(f);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.erreur.set((e?.error as { message?: string })?.message ?? 'Fiche introuvable');
      },
    });
  }

  remplacer(f: FicheEleveDto): void {
    this.fiche.set(f);
  }
}
