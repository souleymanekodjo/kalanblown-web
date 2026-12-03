import { Injectable, Signal, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { EspaceCode, estEspace } from '../../util-modeles/cycles';

/** Compteur de modifications : les écrans de finances se rechargent quand un paiement, un rapprochement ou une relance a lieu. */
@Injectable({ providedIn: 'root' })
export class FinancesEtat {
  readonly version = signal(0);
  modifie(): void {
    this.version.update((v) => v + 1);
  }
}

/** Espace de la route (global ou cycle), lu sur toute la chaîne des routes parentes. À appeler dans un contexte d'injection. */
export function espaceDeRoute(): Signal<EspaceCode> {
  const route = inject(ActivatedRoute);
  return toSignal(
    combineLatest(route.pathFromRoot.map((r) => r.paramMap)).pipe(
      map((ps) => {
        const e = ps.map((p) => p.get('espace')).find((x) => !!x);
        return estEspace(e ?? null) ? (e as EspaceCode) : 'global';
      }),
    ),
    { initialValue: 'global' as EspaceCode },
  );
}
