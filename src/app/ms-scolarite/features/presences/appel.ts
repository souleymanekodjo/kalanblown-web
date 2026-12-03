import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Bandeau, PageHeader } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDateLongue, formaterNombre } from '@shared/utils/format';
import { PresencesApi } from '../../data-access/api/presences-api';
import { AppelDto, LigneAppelDto, MarquePresence } from '../../util-modeles/dto';
import { libelleCycle } from '../../util-modeles/cycles';

const OPTIONS: { cle: MarquePresence; libelle: string; lettre: string }[] = [
  { cle: 'present', libelle: 'Présent', lettre: 'P' },
  { cle: 'absent', libelle: 'Absent', lettre: 'A' },
  { cle: 'retard', libelle: 'Retard', lettre: 'R' },
];

/** Appel d'une classe : un clic par élève, résumé en direct, validation qui prévient les familles (EF-PRE). */
@Component({
  selector: 'kb-appel',
  imports: [RouterLink, PageHeader, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .corps { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 20px; align-items: start; }
    .corps > * { min-width: 0; }
    @media (max-width: 1000px) { .corps { grid-template-columns: minmax(0, 1fr); } }
    .opt { display: inline-flex; border: 1px solid var(--kb-bord-fort); border-radius: var(--kb-rayon); overflow: hidden; }
    .opt button { height: 34px; padding: 0 14px; border: 0; border-left: 1px solid var(--kb-bord-fort); background: var(--kb-surface); font: inherit; font-size: 13px; color: var(--kb-texte-2); cursor: pointer; }
    .opt button:first-child { border-left: 0; }
    .opt button:disabled { cursor: default; opacity: .7; }
    .opt button[aria-pressed='true'].present { background: var(--kb-succes-doux); color: var(--kb-succes); font-weight: 600; }
    .opt button[aria-pressed='true'].absent { background: var(--kb-danger-doux); color: var(--kb-danger); font-weight: 600; }
    .opt button[aria-pressed='true'].retard { background: var(--kb-alerte-doux); color: var(--kb-alerte); font-weight: 600; }
    .cren { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
    .resume { display: flex; flex-direction: column; gap: 10px; }
    .resume .l { display: flex; justify-content: space-between; font-size: 14px; }
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
    tr.abs td { background: var(--kb-danger-doux); }
  `,
  template: `
    <kb-page-header titre="Faire l'appel" [sousTitre]="a() ? a()!.classeNom + ' · ' + a()!.effectif + ' élèves · enregistrement à la validation' : ''">
      <a class="btn" [routerLink]="['/', espaceRetour(), 'presences']">Retour aux présences</a>
    </kb-page-header>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      @if (a(); as a) {
        @if (a.creneaux.length > 1) {
          <div class="cren" role="group" aria-label="Cours de la journée">
            @for (c of a.creneaux; track c.cle) {
              <button type="button" class="fp" [attr.aria-pressed]="c.cle === a.creneau" (click)="creneau(c.cle)">{{ c.debut }} · {{ c.libelle }} @if (c.fait) { ✓ }</button>
            }
          </div>
        }
        @if (a.valide) {
          <kb-bandeau ton="succes">Appel validé à {{ heure(a.valideLe) }}. @if (a.modifiable) { Vous pouvez encore corriger puis valider à nouveau. }</kb-bandeau>
        }
        <div class="corps">
          <section class="card">
            <div class="tete">
              <div><strong>{{ dateLongue(a.date) }} · {{ a.debut }}</strong><div class="k">{{ a.libelle }}</div></div>
              @if (a.modifiable) { <button type="button" class="btn" (click)="toutPresent()">Tout marquer présent</button> }
            </div>
            <table class="tbl">
              <thead><tr><th style="width:48px">N°</th><th>Élève</th><th>Présence</th><th>Détail</th></tr></thead>
              <tbody>
                @for (l of lignes(); track l.eleveId) {
                  <tr [class.abs]="l.statut === 'absent'">
                    <td class="k">{{ l.numero }}</td>
                    <td><strong>{{ l.nom }}</strong> {{ l.prenom }}</td>
                    <td>
                      <span class="opt" role="group" [attr.aria-label]="'Présence de ' + l.prenom + ' ' + l.nom">
                        @for (o of options; track o.cle) {
                          <button type="button" [class]="o.cle" [attr.aria-pressed]="l.statut === o.cle" [disabled]="!a.modifiable" (click)="marquer(l.eleveId, o.cle)">{{ o.libelle }}</button>
                        }
                      </span>
                    </td>
                    <td class="k">
                      @if (l.statut === 'retard') {
                        <input class="inp" type="time" style="width:110px" [value]="l.heureArrivee ?? ''" [disabled]="!a.modifiable" (change)="heure_(l.eleveId, $any($event.target).value)" [attr.aria-label]="'Heure d\\'arrivée de ' + l.prenom" />
                      } @else { {{ l.note ?? '' }} }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
          <aside class="card resume" aria-label="Résumé de l'appel">
            <h2 class="h">Résumé de l'appel</h2>
            <div class="l"><span>Présents</span><strong>{{ compte().present }}</strong></div>
            <div class="l"><span>Absents</span><strong>{{ compte().absent }}</strong></div>
            <div class="l"><span>Retards</span><strong>{{ compte().retard }}</strong></div>
            <div class="l"><span>Taux de présence</span><strong>{{ taux() }}</strong></div>
            @if (compte().absent) {
              <kb-bandeau>{{ compte().absent }} famille{{ compte().absent > 1 ? 's' : '' }} sera prévenue par SMS ou WhatsApp.</kb-bandeau>
            }
            @if (a.modifiable) {
              <button type="button" class="btn p" [disabled]="enCours()" (click)="enregistrer(true)">Valider l'appel et prévenir les familles</button>
              <button type="button" class="btn" [disabled]="enCours()" (click)="enregistrer(false)">Enregistrer sans valider</button>
              <p class="k" style="margin:0">Notification, SMS ou WhatsApp selon le choix de chaque famille.</p>
            } @else { <p class="k" style="margin:0">Vous consultez cet appel en lecture seule.</p> }
          </aside>
        </div>
      }
    </div>
  `,
})
export class Appel {
  readonly classeId = input.required<string>();
  readonly date = input<string>();
  private readonly api = inject(PresencesApi);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);

  readonly options = OPTIONS;
  readonly a = signal<AppelDto | null>(null);
  readonly lignes = signal<LigneAppelDto[]>([]);
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly espaceRetour = computed(() => this.a()?.cycle ?? 'global');
  readonly dateLongue = formaterDateLongue;
  readonly heure = (iso?: string) => iso?.slice(11, 16) ?? '';
  readonly compte = computed(() => {
    const r = { present: 0, absent: 0, retard: 0 };
    for (const l of this.lignes()) r[l.statut]++;
    return r;
  });
  readonly taux = computed(() => {
    const c = this.compte();
    const n = c.present + c.absent + c.retard;
    return n ? formaterNombre(((c.present + c.retard) / n) * 100, 1) + ' %' : '—';
  });
  readonly cycleLibelle = libelleCycle;

  constructor() {
    effect(() => {
      const id = this.classeId();
      const d = this.date();
      untracked(() => this.charger(id, d));
    });
  }

  private charger(id: string, date?: string, creneau?: string): void {
    this.erreur.set(null);
    this.api.appel(id, date, creneau).subscribe({
      next: (a) => this.afficher(a),
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
  private afficher(a: AppelDto): void {
    this.a.set(a);
    this.lignes.set(a.lignes.map((l) => ({ ...l })));
  }

  creneau(cle: string): void {
    const a = this.a();
    if (a) this.charger(a.classeId, a.date, cle);
  }
  marquer(id: string, statut: MarquePresence): void {
    this.lignes.update((ls) => ls.map((l) => (l.eleveId === id ? { ...l, statut, heureArrivee: statut === 'retard' ? (l.heureArrivee ?? this.maintenant()) : undefined } : l)));
  }
  heure_(id: string, valeur: string): void {
    this.lignes.update((ls) => ls.map((l) => (l.eleveId === id ? { ...l, heureArrivee: valeur } : l)));
  }
  toutPresent(): void {
    this.lignes.update((ls) => ls.map((l) => ({ ...l, statut: 'present' as const, heureArrivee: undefined })));
  }
  private maintenant(): string {
    return '';
  }

  enregistrer(valider: boolean): void {
    const a = this.a();
    if (!a) return;
    this.enCours.set(true);
    this.erreur.set(null);
    this.api
      .enregistrerAppel({ classeId: a.classeId, date: a.date, creneau: a.creneau, valider, lignes: this.lignes().map((l) => ({ eleveId: l.eleveId, statut: l.statut, heureArrivee: l.heureArrivee || undefined })) })
      .subscribe({
        next: (r) => {
          this.enCours.set(false);
          this.afficher(r);
          this.toasts.succes(valider ? 'Appel validé · familles prévenues' : 'Appel enregistré');
          if (valider && r.creneaux.every((c) => c.fait)) void this.router.navigate(['/', r.cycle, 'presences']);
        },
        error: (e) => {
          this.enCours.set(false);
          this.erreur.set(messageErreur(e));
        },
      });
  }
}
