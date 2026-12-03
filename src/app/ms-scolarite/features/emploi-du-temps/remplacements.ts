import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Bandeau, EtatVide, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { EdtApi } from '../../data-access/api/edt-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { RemplacementDto } from '../../util-modeles/dto';

/** Remplacement des enseignants absents aujourd'hui : désignation d'un collègue libre sur le créneau (SFD § 5.10). */
@Component({
  selector: 'kb-remplacements',
  imports: [PageHeader, Statut, Bandeau, EtatVide, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kb-page-header titre="Remplacements" sousTitre="Cours d'aujourd'hui dont l'enseignant est absent">
      <a class="btn" [routerLink]="['/', espace(), 'emploi-du-temps']">Emploi du temps</a>
    </kb-page-header>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <section class="card">
        @if (l(); as l) {
          <table class="tbl">
            <thead><tr><th>Horaire</th><th>Classe</th><th>Matière</th><th>Enseignant absent</th><th>Remplaçant</th></tr></thead>
            <tbody>
              @for (r of l; track r.creneauId) {
                <tr>
                  <td>{{ r.debut }}–{{ r.fin }}</td><td><strong>{{ r.classe }}</strong></td><td>{{ r.matiere }} · {{ r.salle }}</td><td>{{ r.enseignantAbsent }}</td>
                  <td>
                    @if (r.remplacant) { <kb-statut [libelle]="r.remplacant" ton="succes" /> }
                    @if (peutModifier()) {
                      <select class="inp" [attr.aria-label]="'Remplaçant pour ' + r.classe" [ngModel]="r.remplacantId ?? ''" (ngModelChange)="designer(r, $event)">
                        <option value="">{{ r.remplacantId ? 'Retirer le remplaçant' : 'Désigner…' }}</option>
                        @for (m of r.disponibles; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
                      </select>
                    }
                  </td>
                </tr>
              } @empty { <tr><td colspan="5"><kb-etat-vide icone="valider" titre="Aucun remplacement à organiser" texte="Tous les enseignants sont présents aujourd'hui." /></td></tr> }
            </tbody>
          </table>
        }
      </section>
    </div>
  `,
})
export class Remplacements {
  private readonly api = inject(EdtApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => p.get('espace') ?? 'global')), { initialValue: 'global' });
  readonly l = signal<RemplacementDto[] | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly peutModifier = () => this.utilisateur.peut('parametres', 'gerer');

  constructor() {
    this.api.remplacements('global').subscribe({ next: (l) => this.l.set(l), error: (e) => this.erreur.set(messageErreur(e)) });
  }
  designer(r: RemplacementDto, id: string): void {
    this.erreur.set(null);
    this.api.designerRemplacant(r.creneauId, id || null).subscribe({
      next: (l) => {
        this.l.set(l);
        this.toasts.succes(id ? 'Remplaçant désigné' : 'Remplaçant retiré');
      },
      error: (e) => {
        this.erreur.set(messageErreur(e));
        this.api.remplacements('global').subscribe((l) => this.l.set(l));
      },
    });
  }
}
