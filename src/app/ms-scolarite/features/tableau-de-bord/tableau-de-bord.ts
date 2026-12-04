import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CyclePastille, Kpi, PageHeader, Progress, Statut } from '@shared/ui/petits-composants';
import { imprimer } from '@shared/export/export';
import { formaterDate, formaterDateLongue, formaterMontant, formaterNombre, nomMois } from '@shared/utils/format';
import { DashboardApi } from '../../data-access/api/dashboard-api';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { EspaceCode, estEspace, infoCycle, libelleCycle } from '../../util-modeles/cycles';
import { DashboardDto, LigneClasseDashDto } from '../../util-modeles/dto';
import { ETAPES_BULLETIN, PRIORITES } from '../../util-modeles/libelles';

/** Tableau de bord : vue globale (direction) ou d'un cycle ; chaque bloc respecte les droits de l'utilisateur (SFD § 5.1). */
@Component({
  selector: 'kb-tableau-de-bord',
  imports: [PageHeader, Kpi, Progress, Statut, CyclePastille, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .liste { list-style: none; margin: 0; padding: 0; }
    .liste li { display: flex; justify-content: space-between; gap: 12px; padding: 11px 0; border-bottom: 1px solid var(--kb-separateur); align-items: center; }
    .liste li:last-child { border-bottom: 0; }
    .liste small, .sous { display: block; color: var(--kb-texte-3); font-size: 12px; }
    .rapide { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1px solid var(--kb-bord); border-radius: var(--kb-rayon); text-decoration: none; color: var(--kb-texte); margin-bottom: 8px; }
    .rapide:hover { border-color: var(--kb-primaire); background: var(--kb-primaire-doux); }
    .rapide small { color: var(--kb-texte-3); }
    td.taux { white-space: nowrap; min-width: 150px; }
    .tete { display: flex; justify-content: space-between; align-items: center; }
  `,
  template: `
    @if (d(); as d) {
      <kb-page-header [titre]="titre()" [sousTitre]="sousTitre()">
        @if (global()) {
          <button type="button" class="btn" (click)="imprimer()">Exporter</button>
          @if (peutInscrire()) { <a class="btn p" [routerLink]="['/', 'global', 'admissions', 'nouvelle']">Inscrire un élève</a> }
        }
      </kb-page-header>
      <div class="page">
        <div class="grid-4">
          <kb-kpi titre="Élèves inscrits" [valeur]="d.eleves" [detail]="global() ? d.cycles.length + ' cycles' : classesLibelle()" />
          @if (d.presencesVisibles) {
            <kb-kpi titre="Présents aujourd'hui" [valeur]="d.presents" [detail]="tauxPresence() + ' % · ' + d.absents + ' absents' + (d.appelsAFaire ? ' · ' + d.appelsAFaireNoms.join(', ') + ' : appel à faire' : '')" [ton]="d.appelsAFaire ? 'alerte' : 'succes'" />
          }
          @if (global() && d.finances; as f) {
            <kb-kpi [titre]="'Encaissé en ' + mois()" [valeur]="montant(f.encaisseMois)" [detail]="pctEncaisse(f) + ' % du montant attendu'" />
            <kb-kpi titre="Impayés à recouvrer" [valeur]="montant(f.impayes)" [detail]="f.famillesImpayes + ' familles · ' + f.famillesRetard + ' en retard'" [ton]="f.impayes ? 'alerte' : 'neutre'" />
          } @else if (d.carnets; as c) {
            <kb-kpi titre="Carnets complets" [valeur]="c.complets + ' / ' + c.attendus" [detail]="c.periode" [ton]="c.complets < c.attendus ? 'alerte' : 'succes'" />
            <kb-kpi titre="Domaines à renforcer" [valeur]="c.aRenforcer" detail="sur la période" />
          } @else if (!global()) {
            <kb-kpi titre="Notes de la période" [valeur]="d.notes.pourcent + ' %'" [detail]="'clôture le ' + date(d.notes.cloture)" />
            <kb-kpi titre="Bulletins à valider" [valeur]="d.bulletinsAValider.length" [detail]="d.bulletinsAValider.join(', ') || 'rien en attente'" [ton]="d.bulletinsAValider.length ? 'alerte' : 'neutre'" />
          }
        </div>

        <div class="grid-main">
          <div class="pile">
            @if (d.journalCreche; as j) {
              <section class="card">
                <div class="tete"><h2 class="h">Journée de la crèche</h2><a class="btn sm" [routerLink]="['/', espace(), 'journal']">Ouvrir le journal</a></div>
                <div class="grid-4">
                  <kb-kpi titre="Arrivées" [valeur]="j.arrives + ' / ' + d.eleves" />
                  <kb-kpi titre="Repas notés" [valeur]="j.repas" />
                  <kb-kpi titre="Siestes en cours" [valeur]="j.siestes" />
                  <kb-kpi titre="Changes" [valeur]="j.changes" />
                </div>
                @if (j.sansArrivee.length) { <p class="k">Pas encore arrivés : {{ j.sansArrivee.join(', ') }}.</p> }
              </section>
            }
            @if (d.carnets; as c) {
              <section class="card">
                <div class="tete"><h2 class="h">Carnets · {{ c.periode }}</h2><a class="btn sm" [routerLink]="['/', espace(), espace() === 'creche' ? 'developpement' : 'carnet']">{{ espace() === 'creche' ? 'Développement' : 'Carnet de suivi' }}</a></div>
                <kb-progress [pourcent]="c.attendus ? arrondi((c.complets / c.attendus) * 100) : 0" />
                <p class="k">{{ c.complets }} carnets complets sur {{ c.attendus }} · {{ c.aRenforcer }} domaine(s) à renforcer.</p>
              </section>
            }
            @if (global()) {
              <section class="card">
                <h2 class="h">Effectifs et présence par cycle</h2>
                <table class="tbl">
                  <thead><tr><th>Cycle</th><th class="num">Classes</th><th class="num">Élèves</th><th class="num">Présents</th><th>Taux</th><th></th></tr></thead>
                  <tbody>
                    @for (c of d.cycles; track c.cycle) {
                      <tr>
                        <td><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></td>
                        <td class="num">{{ c.classes }}</td><td class="num">{{ c.eleves }}</td>
                        <td class="num">{{ d.presencesVisibles ? c.presents : '—' }}</td>
                        <td class="taux">@if (d.presencesVisibles && c.taux !== null) { <kb-progress [pourcent]="arrondi(c.taux)" /> }</td>
                        <td class="num"><a class="btn sm" [routerLink]="['/', c.cycle, 'tableau-de-bord']">Ouvrir</a></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            } @else {
              <section class="card">
                <div class="tete"><h2 class="h">Classes · aujourd'hui</h2><a class="btn sm" [routerLink]="['/', espace(), 'presences']">Présences</a></div>
                <table class="tbl">
                  <thead><tr><th>Classe</th><th class="num">Élèves</th><th class="num">Présents</th><th>Taux</th><th>Bulletins</th></tr></thead>
                  <tbody>
                    @for (c of d.classes; track c.classeId) {
                      <tr>
                        <td><a class="strong" [routerLink]="['/', c.cycle, 'classes', c.classeId]">{{ c.nom }}</a><span class="sous">{{ c.remplacant ?? c.titulaireNom }}</span></td>
                        <td class="num">{{ c.effectif }}</td>
                        <td class="num">{{ c.presents ?? '—' }}</td>
                        <td class="taux">
                          @if (c.taux !== null) { <kb-progress [pourcent]="arrondi(c.taux)" /> }
                          @else if (d.presencesVisibles) { <kb-statut libelle="Appel à faire" ton="danger" /> }
                        </td>
                        <td>@if (c.etapeBulletin) { <kb-statut [libelle]="etape(c).libelle" [ton]="etape(c).ton" /> } @else { <span class="k">—</span> }</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }

            @if (global() && d.bulletins.length) {
              <section class="card">
                <h2 class="h">Bulletins de la période</h2>
                <ul class="liste">
                  @for (b of d.bulletins; track b.cycle) {
                    <li><span><kb-cycle [code]="b.cycle" [libelle]="cyc(b.cycle)" /> <small>{{ etapeLibelle(b.etape) }}</small></span><kb-progress [pourcent]="b.pourcentNotes" /></li>
                  }
                </ul>
              </section>
            }
            @if (global() && d.activites.length) {
              <section class="card">
                <h2 class="h">Activité récente</h2>
                <ul class="liste">
                  @for (a of d.activites; track $index) { <li><span><strong>{{ a.titre }}</strong><small>{{ a.detail }}</small></span><span class="k">{{ a.quand }}</span></li> }
                </ul>
              </section>
            }
          </div>

          <div class="pile">
            <section class="card">
              <div class="tete"><h2 class="h">À traiter</h2><a class="btn sm" [routerLink]="['/', espace(), 'a-traiter']">Tout voir · {{ d.tachesTotal }}</a></div>
              <ul class="liste">
                @for (t of d.taches; track t.id) {
                  <li>
                    <span><a [routerLink]="t.lien" class="strong">{{ t.titre }}</a><small>{{ t.detail }}</small></span>
                    <kb-statut [libelle]="prio(t.priorite).libelle" [ton]="prio(t.priorite).ton" />
                  </li>
                } @empty { <li class="k">Rien à traiter. Bravo !</li> }
              </ul>
            </section>
            @if (!global()) {
              <section class="card">
                <h2 class="h">Actions rapides</h2>
                @if (d.appelsAFaire) { <a class="rapide" [routerLink]="['/', espace(), 'presences']"><strong>Appel · {{ d.appelsAFaireNoms[0] }}</strong><small>Prévenir le remplaçant si besoin</small></a> }
                <a class="rapide" [routerLink]="['/', espace(), 'presences', 'absences']"><strong>Absences à justifier · {{ d.absencesAJustifier }}</strong><small>{{ d.retardsAJustifier }} retard(s) à justifier</small></a>
                <a class="rapide" [routerLink]="['/', espace(), 'admissions']"><strong>Admissions</strong><small>Dossiers en cours du cycle</small></a>
              </section>
            }
            @if (global() && d.echeances.length) {
              <section class="card">
                <h2 class="h">Prochaines échéances</h2>
                <ul class="liste">
                  @for (e of d.echeances; track $index) { <li><span>{{ e.titre }}</span><span class="k">{{ courte(e.date) }}</span></li> }
                </ul>
              </section>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class TableauDeBord {
  private readonly api = inject(DashboardApi);
  private readonly utilisateur = inject(Utilisateur);
  private readonly route = inject(ActivatedRoute);

  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly d = signal<DashboardDto | null>(null);
  readonly global = computed(() => this.espace() === 'global');
  readonly cyc = libelleCycle;
  readonly date = formaterDate;
  readonly montant = formaterMontant;
  readonly arrondi = Math.round;
  readonly prio = (p: keyof typeof PRIORITES) => PRIORITES[p];
  readonly etape = (c: LigneClasseDashDto) => ETAPES_BULLETIN[c.etapeBulletin!];
  readonly etapeLibelle = (e: 1 | 2 | 3 | 4 | 5) => ETAPES_BULLETIN[e].libelle;
  readonly peutInscrire = computed(() => this.utilisateur.peut('admissions', 'gerer', 'global'));
  readonly titre = computed(() => (this.global() ? `Bonjour, ${this.utilisateur.membre()?.prenom ?? ''}` : libelleCycle(this.espace())));
  readonly classesLibelle = computed(() => {
    const d = this.d();
    return d ? `${d.classes.length} classes · ${infoCycle(this.espace() as never).libelle}` : '';
  });
  readonly sousTitre = computed(() => {
    const d = this.d();
    if (!d) return '';
    const j = formaterDateLongue(d.date);
    const nb = d.classes.length;
    return this.global() ? `${j} · ${d.cycles.length} cycles · ${nb} classes` : `${d.eleves} élèves · ${nb} classes · ${j}`;
  });
  readonly mois = computed(() => (this.d() ? nomMois(Number(this.d()!.date.slice(5, 7)) - 1) : ''));
  readonly tauxPresence = computed(() => {
    const d = this.d();
    return d && d.eleves ? formaterNombre((d.presents / d.eleves) * 100, 1) : '—';
  });
  readonly pctEncaisse = (f: NonNullable<DashboardDto['finances']>) => (f.attenduMois ? formaterNombre((f.encaisseMois / f.attenduMois) * 100, 1) : '—');
  readonly courte = (iso: string) => formaterDate(iso).slice(0, 5);
  readonly imprimer = () => imprimer();

  constructor() {
    effect(() => this.api.charger(this.espace()).subscribe((d) => this.d.set(d)));
  }
}
