import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, map, switchMap } from 'rxjs';
import { CyclePastille, EtatVide, PageHeader } from '@shared/ui/petits-composants';
import { CycleCode, libelleCycle } from '../../util-modeles/cycles';
import { ClasseNotesDto, NotesApi } from '../../data-access/api/bulletins-api';

/** Point d'entrée de la saisie des notes : classes et matières accessibles à l'utilisateur (SFD § 5.8). */
@Component({
  selector: 'kb-accueil-notes',
  imports: [PageHeader, CyclePastille, EtatVide, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .liste { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
    .mats { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .mats a { padding: 6px 12px; border: 1px solid var(--kb-bord-fort); border-radius: 999px; font-size: 13px; color: var(--kb-texte); text-decoration: none; }
    .mats a:hover { border-color: var(--kb-primaire); background: var(--kb-primaire-doux); }
  `,
  template: `
    <kb-page-header titre="Saisie des notes" sousTitre="Choisir une classe et une matière" />
    <div class="page">
      @if (classes(); as cl) {
        <div class="liste">
          @for (c of cl; track c.id) {
            <section class="card">
              <div class="cluster" style="justify-content:space-between"><h2 class="h" style="margin:0">{{ c.nom }}</h2><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></div>
              <div class="mats">
                @for (m of c.matieres; track m.id) { <a [routerLink]="['/', c.cycle, 'notes', c.id, m.id]">{{ m.nom }}</a> }
              </div>
            </section>
          } @empty { <div class="card"><kb-etat-vide icone="info" titre="Aucune classe" texte="Aucune classe ne vous est affectée dans cet espace." /></div> }
        </div>
      }
    </div>
  `,
})
export class AccueilNotes {
  readonly cyc = (c: string) => libelleCycle(c as CycleCode);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(NotesApi);
  readonly classes = toSignal(this.route.paramMap.pipe(map((p) => p.get('espace') ?? 'global'), switchMap((e): Observable<ClasseNotesDto[] | null> => this.api.classes(e))), { initialValue: null as ClasseNotesDto[] | null });
}
