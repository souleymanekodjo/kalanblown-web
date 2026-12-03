import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { BootstrapDto } from '../../util-modeles/dto';
import { Classe, Matiere, Niveau, Periode } from '../../util-modeles/modeles';
import { CycleCode } from '../../util-modeles/cycles';
import { Utilisateur } from './utilisateur';

/** Données de référence de l'établissement, chargées une fois après la connexion (GET /api/bootstrap). */
@Injectable({ providedIn: 'root' })
export class Referentiel {
  private readonly http = inject(HttpClient);
  private readonly utilisateur = inject(Utilisateur);
  private readonly donnees = signal<BootstrapDto | null>(null);

  readonly pret = computed(() => this.donnees() !== null);
  readonly maintenant = computed(() => this.donnees()?.maintenant ?? '');
  readonly aujourdhui = computed(() => this.maintenant().slice(0, 10));
  readonly etablissement = computed(() => this.donnees()?.etablissement ?? null);
  readonly annee = computed(() => this.donnees()?.annee ?? null);
  readonly periodes = computed(() => this.donnees()?.periodes ?? []);
  readonly periodeCourante = computed<Periode | null>(() => {
    const auj = this.aujourdhui();
    return this.periodes().find((p) => p.debut <= auj && auj <= p.fin) ?? this.periodes()[0] ?? null;
  });
  readonly cyclesConfig = computed(() => this.donnees()?.cyclesConfig ?? []);
  readonly effectifs = computed(() => this.donnees()?.effectifs ?? {});
  readonly niveaux = computed(() => this.donnees()?.niveaux ?? []);
  readonly classes = computed(() => this.donnees()?.classes ?? []);
  readonly matieres = computed(() => this.donnees()?.matieres ?? []);
  readonly matieresNiveau = computed(() => this.donnees()?.matieresNiveau ?? []);
  readonly salles = computed(() => this.donnees()?.salles ?? []);
  readonly fonctions = computed(() => this.donnees()?.fonctions ?? []);
  readonly membres = computed(() => this.donnees()?.membres ?? []);
  readonly parametres = computed(() => this.donnees()?.parametres ?? null);

  charger(): Observable<BootstrapDto> {
    return this.http.get<BootstrapDto>('/api/bootstrap').pipe(
      tap((d) => {
        this.donnees.set(d);
        this.utilisateur.cyclesActifs.set(d.cyclesConfig.filter((c) => c.actif).map((c) => c.code));
      }),
    );
  }

  classe(id: string | null | undefined): Classe | undefined {
    return this.classes().find((c) => c.id === id);
  }
  niveau(id: string | null | undefined): Niveau | undefined {
    return this.niveaux().find((n) => n.id === id);
  }
  matiere(id: string | null | undefined): Matiere | undefined {
    return this.matieres().find((m) => m.id === id);
  }
  membre(id: string | null | undefined) {
    return this.membres().find((m) => m.id === id);
  }
  classesDuCycle(cycle: CycleCode | 'global'): Classe[] {
    const visibles = this.utilisateur.perimetre();
    return this.classes().filter((c) => visibles.includes(c.cycle) && (cycle === 'global' || c.cycle === cycle));
  }
}
