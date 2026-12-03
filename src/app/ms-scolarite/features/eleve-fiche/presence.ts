import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Bandeau, EtatVide, Kpi, Statut } from '@shared/ui/petits-composants';
import { formaterDate, formaterNombre, nomMois } from '@shared/utils/format';
import { PresencesApi } from '../../data-access/api/presences-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { JourEleveDto, PresenceEleveDto } from '../../util-modeles/dto';

const MARQUES: Record<NonNullable<JourEleveDto['marque']>, { libelle: string; classe: string }> = {
  P: { libelle: 'Présent', classe: 'p' },
  A: { libelle: 'Absent', classe: 'a' },
  R: { libelle: 'Retard', classe: 'r' },
  E: { libelle: 'Excusé', classe: 'e' },
};
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

/** Onglet « Présence » de la fiche élève : calendrier du mois, totaux depuis la rentrée, justifications (SFD § 5.6). */
@Component({
  selector: 'kb-fiche-presence',
  imports: [Kpi, Statut, EtatVide, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cal { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
    .cal .j { text-align: center; font-size: 12px; font-weight: 600; color: var(--kb-texte-3); }
    .cell { border: 1px solid var(--kb-bord); border-radius: 10px; padding: 8px 6px; text-align: center; font-size: 12px; color: var(--kb-texte-3); min-height: 54px; display: flex; flex-direction: column; gap: 2px; }
    .cell b { font-size: 15px; }
    .cell.p { background: var(--kb-succes-doux); color: var(--kb-succes); border-color: transparent; }
    .cell.a { background: var(--kb-danger-doux); color: var(--kb-danger); border-color: transparent; }
    .cell.r { background: var(--kb-alerte-doux); color: var(--kb-alerte); border-color: transparent; }
    .cell.e { background: var(--kb-info-doux); color: var(--kb-info); border-color: transparent; }
    .cell.vide { visibility: hidden; }
    .nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .jus { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--kb-separateur); align-items: center; }
    .jus:last-child { border-bottom: 0; }
  `,
  template: `
    @if (d(); as d) {
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Présences" [valeur]="d.presences" [detail]="'sur ' + d.jours + ' jours d\\'appel'" />
          <kb-kpi titre="Absences justifiées" [valeur]="d.absencesJustifiees" />
          <kb-kpi titre="Non justifiées" [valeur]="d.absencesNonJustifiees" [ton]="d.absencesNonJustifiees ? 'alerte' : 'neutre'" />
          <kb-kpi titre="Taux de présence" [valeur]="d.taux === null ? '—' : formaterNombre(d.taux, 0) + ' %'" [detail]="'depuis le ' + date(d.depuis) + ' · ' + d.retards + ' retard(s)'" [ton]="d.taux !== null && d.taux < 90 ? 'alerte' : 'succes'" />
        </div>
        <div class="grid-main">
          <section class="card">
            <div class="nav">
              <h2 class="h" style="margin:0">{{ titreMois() }}</h2>
              <span class="cluster">
                <button type="button" class="btn sm" (click)="decaler(-1)" aria-label="Mois précédent">‹</button>
                <button type="button" class="btn sm" (click)="decaler(1)" aria-label="Mois suivant">›</button>
              </span>
            </div>
            <div class="cal" role="grid" aria-label="Calendrier de présence">
              @for (j of jours; track j) { <span class="j">{{ j }}</span> }
              @for (v of vides(); track $index) { <span class="cell vide"></span> }
              @for (c of d.calendrier; track c.date) {
                <span class="cell" [class]="c.marque ? marques[c.marque].classe : ''" [attr.title]="c.marque ? marques[c.marque].libelle : 'Pas encore fait'">
                  <b>{{ c.marque ?? '·' }}</b>{{ jour(c.date) }}
                </span>
              }
            </div>
            <p class="k" style="margin-bottom:0">P présent · A absent · R retard · E excusé. Les jours sans marque n'ont pas encore été faits. Les absences sont visibles par la famille dès la saisie.</p>
          </section>
          <section class="card">
            <h2 class="h">Justifications</h2>
            @for (a of d.justifications; track a.presenceId) {
              <div class="jus">
                <span><strong>{{ date(a.date) }} · {{ a.statut === 'retard' ? 'Retard' : 'Absence' }}</strong>
                  <span class="k" style="display:block">{{ a.justification ? a.justification.motif + (a.justification.piece ? ' · ' + a.justification.piece : '') : (a.statut === 'retard' && a.heureArrivee ? 'Arrivée à ' + a.heureArrivee + ', motif non renseigné' : 'Aucun justificatif') }}</span></span>
                @if (a.justification?.statut === 'acceptee') { <kb-statut libelle="Justifiée" ton="succes" /> }
                @else if (a.justification?.statut === 'en_attente') { <kb-statut libelle="À examiner" ton="info" /> }
                @else if (a.justification?.statut === 'refusee') { <kb-statut libelle="Refusée" ton="neutre" /> }
                @else { <kb-statut libelle="À justifier" ton="alerte" /> }
              </div>
            } @empty {
              <kb-etat-vide icone="valider" titre="Aucune absence" texte="Aucune absence ni retard depuis la rentrée." />
            }
          </section>
        </div>
      </div>
    } @else if (erreur()) {
      <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div>
    }
  `,
})
export class OngletPresence {
  private readonly api = inject(PresencesApi);
  private readonly store = inject(FicheEleve);
  readonly d = signal<PresenceEleveDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly mois = signal<string | undefined>(undefined);
  readonly marques = MARQUES;
  readonly jours = JOURS;
  readonly date = formaterDate;
  readonly formaterNombre = formaterNombre;
  readonly titreMois = computed(() => {
    const m = this.d()?.mois;
    return m ? `${nomMois(Number(m.slice(5)) - 1)} ${m.slice(0, 4)}` : '';
  });
  readonly vides = computed(() => {
    const premier = this.d()?.calendrier[0];
    if (!premier) return [];
    const w = new Date(`${premier.date}T12:00:00`).getDay();
    return Array.from({ length: Math.max(0, w - 1) });
  });
  readonly jour = (iso: string) => iso.slice(8) + '/' + iso.slice(5, 7);

  constructor() {
    effect(() => {
      const e = this.store.eleve();
      const mois = this.mois();
      if (e) this.api.eleve(e.id, mois).subscribe({ next: (d) => this.d.set(d), error: () => this.erreur.set('Impossible de charger la présence.') });
    });
  }
  decaler(n: number): void {
    const m = this.d()?.mois;
    if (!m) return;
    const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1);
    this.mois.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
}
