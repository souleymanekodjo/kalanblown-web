import { Injectable, computed, signal } from '@angular/core';
import { ContexteAcces, droitEspace, espacesProposes, niveauAuMoins, perimetre, aPermission } from '../../util-acces/acces';
import { Domaine, NiveauDroit, Permission } from '../../util-modeles/acces';
import { CycleCode, EspaceCode } from '../../util-modeles/cycles';
import { SessionDto } from '../../util-modeles/dto';

/** Utilisateur connecté et ses droits effectifs (SFD § 4), à consulter depuis les écrans pour afficher ou masquer les actions. */
@Injectable({ providedIn: 'root' })
export class Utilisateur {
  readonly session = signal<SessionDto | null>(null);
  /** Cycles actifs de l'établissement, renseignés au chargement du référentiel. */
  readonly cyclesActifs = signal<CycleCode[]>(['creche', 'maternelle', 'primaire', 'college', 'lycee']);

  readonly membre = computed(() => this.session()?.membre ?? null);
  readonly fonction = computed(() => this.session()?.fonction ?? null);
  readonly acces = computed<ContexteAcces | null>(() => {
    const s = this.session();
    return s ? { membre: { ...s.membre }, fonction: s.fonction, cyclesActifs: this.cyclesActifs() } : null;
  });
  readonly perimetre = computed<CycleCode[]>(() => {
    const a = this.acces();
    return a ? perimetre(a) : [];
  });
  readonly espaces = computed(() => {
    const a = this.acces();
    return a ? espacesProposes(a) : { espaces: [] as EspaceCode[], verrouille: true };
  });

  definir(s: SessionDto | null): void {
    this.session.set(s);
  }

  /** Droit sur un domaine dans un espace (global = meilleur droit sur le périmètre). */
  droit(domaine: Domaine, espace: EspaceCode = 'global'): NiveauDroit {
    const a = this.acces();
    return a ? droitEspace(a, domaine, espace) : 'aucun';
  }

  peut(domaine: Domaine, niveau: NiveauDroit = 'consulter', espace: EspaceCode = 'global'): boolean {
    return niveauAuMoins(this.droit(domaine, espace), niveau);
  }

  permission(p: Permission): boolean {
    const a = this.acces();
    return !!a && aPermission(a, p);
  }
}
