import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Bandeau, Progress, Statut } from '@shared/ui/petits-composants';
import { formaterDate, formaterDateCourte, formaterMontant, formaterNombre, formaterTelephone, age, formaterDateHeure } from '@shared/utils/format';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { Referentiel } from '../../data-access/stores/referentiel';
import { STATUTS_LIGNE, CANAUX } from '../../util-modeles/libelles';

@Component({
  selector: 'kb-fiche-vue-ensemble',
  imports: [RouterLink, Statut, Bandeau],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dl { display: grid; grid-template-columns: 150px 1fr; gap: 8px 12px; margin: 0; font-size: 14px; }
    dt { color: var(--kb-texte-3); }
    dd { margin: 0; }
    .lien { font-size: 13px; }
    .ligne { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--kb-separateur); font-size: 14px; }
    .ligne:last-child { border-bottom: 0; }
  `,
  template: `
    @if (f(); as fi) {
      <div class="page">
        @if (fi.piecesManquantes.length) {
          <kb-bandeau ton="alerte">Dossier incomplet : {{ fi.piecesManquantes.join(', ') }}.</kb-bandeau>
        }
        <div class="grid-2">
          <section class="card" aria-labelledby="h-id">
            <h2 class="h" id="h-id">Identité</h2>
            <dl>
              <dt>Né(e) le</dt><dd>{{ date(fi.eleve.dateNaissance) }} à {{ fi.eleve.lieuNaissance }} · {{ ageEleve() }} ans</dd>
              <dt>Sexe</dt><dd>{{ fi.eleve.sexe === 'F' ? 'Féminin' : 'Masculin' }}</dd>
              <dt>Adresse</dt><dd>{{ fi.eleve.adresse }}</dd>
              <dt>Allergies</dt><dd>{{ fi.eleve.sante.allergies || 'Aucune connue' }}</dd>
              @if (fi.eleve.sante.traitements) {
                <dt>Traitements</dt><dd>{{ fi.eleve.sante.traitements }}</dd>
              }
              <dt>Urgence</dt><dd>{{ fi.eleve.sante.urgenceNom }} · {{ tel(fi.eleve.sante.urgenceTelephone) }}</dd>
            </dl>
          </section>

          <section class="card" aria-labelledby="h-fam">
            <h2 class="h" id="h-fam">Famille</h2>
            @for (r of fi.responsables; track r.id) {
              <div class="ligne" style="flex-direction:column;gap:2px">
                <span class="k">{{ r.lien }}{{ r.principal ? ' · contact principal' : '' }}{{ r.payeur ? ' · payeur' : '' }}</span>
                <strong>{{ r.prenom }} {{ r.nom }}</strong>
                <span>{{ tel(r.telephone) }}</span>
                <span class="k">Canaux : {{ canaux(r.canaux, r.aApplication) }}</span>
              </div>
            }
            @if (fi.eleve.personnesAutorisees.length) {
              <p class="k" style="margin:10px 0 2px">Autorisées à récupérer l'enfant</p>
              @for (p of fi.eleve.personnesAutorisees; track p.id) {
                <div>{{ p.nom }} <span class="k">· {{ p.lien }} · {{ tel(p.telephone) }}</span></div>
              }
            }
          </section>
        </div>

        <div class="grid-2">
          @if (fi.resultats; as r) {
            <section class="card" aria-labelledby="h-res">
              <div class="between"><h2 class="h" id="h-res" style="margin:0">Résultats · {{ r.periode }}</h2><a class="lien" [routerLink]="'../scolarite'">Voir les notes</a></div>
              <dl style="margin-top:12px">
                <dt>Moyenne générale</dt><dd><strong style="font-size:18px">{{ nombre(r.moyenne) }}</strong> / 20 · {{ r.provisoire ? 'provisoire' : 'validée' }}</dd>
                <dt>Rang</dt><dd>{{ r.rang }} sur {{ r.effectif }}</dd>
                <dt>Moyenne de la classe</dt><dd>{{ nombre(r.moyenneClasse) }}</dd>
                @if (r.pointFort) {
                  <dt>Point fort</dt><dd>{{ matiere(r.pointFort.matiereId) }} · {{ nombre(r.pointFort.moyenne) }}</dd>
                }
                @if (r.aRenforcer) {
                  <dt>À renforcer</dt><dd>{{ matiere(r.aRenforcer.matiereId) }} · {{ nombre(r.aRenforcer.moyenne) }}</dd>
                }
              </dl>
            </section>
          }

          <section class="card" aria-labelledby="h-pre">
            <div class="between"><h2 class="h" id="h-pre" style="margin:0">Présence</h2><a class="lien" [routerLink]="'../presence'">Détail</a></div>
            <dl style="margin-top:12px">
              <dt>Taux depuis le {{ dateCourte(fi.presence.depuis) }}</dt><dd>{{ fi.presence.taux === null ? '—' : nombre(fi.presence.taux, 0) + ' %' }}</dd>
              <dt>Absences justifiées</dt><dd>{{ fi.presence.absencesJustifiees.length }}{{ listeDates(fi.presence.absencesJustifiees) }}</dd>
              @if (fi.presence.absencesNonJustifiees) {
                <dt>Sans justificatif</dt><dd class="txt-danger">{{ fi.presence.absencesNonJustifiees }}</dd>
              }
              <dt>Retards</dt><dd>{{ fi.presence.retards.length }}</dd>
              <dt>Aujourd'hui</dt>
              <dd>
                @switch (fi.presence.aujourdhui) {
                  @case ('present') { <kb-statut libelle="Présent(e)" ton="succes" /> }
                  @case ('retard') { <kb-statut [libelle]="'En retard · ' + (fi.presence.heureArrivee ?? '')" ton="alerte" /> }
                  @case ('absent') { <kb-statut libelle="Absent(e)" ton="danger" /> }
                  @default { <kb-statut libelle="Appel pas encore fait" ton="neutre" /> }
                }
              </dd>
            </dl>
          </section>
        </div>

        <div class="grid-2">
          @if (voirFinances()) {
            <section class="card" aria-labelledby="h-fin">
              <div class="between"><h2 class="h" id="h-fin" style="margin:0">Finances</h2><a class="lien" [routerLink]="'../finances'">Échéancier</a></div>
              <div style="margin-top:8px">
                @for (l of fi.finances; track l.id) {
                  <div class="ligne">
                    <span>{{ l.libelle }}</span>
                    <span class="cluster" style="gap:8px">
                      <kb-statut [libelle]="statutLigne(l.statut).libelle" [ton]="statutLigne(l.statut).ton" />
                      <span class="tab-num">{{ montant(l.reste > 0 ? l.reste : l.montant - l.remise) }}</span>
                    </span>
                  </div>
                } @empty {
                  <p class="muted">Aucune échéance.</p>
                }
              </div>
            </section>
          }
          <section class="card" aria-labelledby="h-act">
            <div class="between"><h2 class="h" id="h-act" style="margin:0">Dernières activités</h2><a class="lien" [routerLink]="'../historique'">Historique</a></div>
            <div style="margin-top:8px">
              @for (a of fi.activites.slice(0, 5); track a.id) {
                <div class="ligne"><span><span class="k">{{ dateCourte(a.date) }}</span> · {{ a.titre }}</span></div>
              } @empty {
                <p class="muted">Aucune activité.</p>
              }
            </div>
          </section>
        </div>
      </div>
    }
  `,
})
export class VueEnsemble {
  private readonly store = inject(FicheEleve);
  private readonly referentiel = inject(Referentiel);
  readonly f = this.store.fiche;
  readonly date = formaterDate;
  readonly dateCourte = formaterDateCourte;
  readonly tel = formaterTelephone;
  readonly nombre = (v: number | null, d = 2) => formaterNombre(v, d);
  readonly montant = formaterMontant;
  readonly statutLigne = (s: string) => STATUTS_LIGNE[s as keyof typeof STATUTS_LIGNE];
  readonly ageEleve = computed(() => {
    const e = this.f()?.eleve;
    return e ? age(e.dateNaissance, this.referentiel.aujourdhui()) : '';
  });
  readonly voirFinances = computed(() => (this.f()?.finances.length ?? 0) > 0);
  matiere = (id: string) => this.referentiel.matiere(id)?.nom ?? id;
  canaux = (l: string[], app: boolean) => [...(app ? ['Application'] : []), ...l.filter((c) => c !== 'app').map((c) => CANAUX[c as keyof typeof CANAUX] ?? c)].join(', ') || '—';
  listeDates = (l: { date: string }[]) => (l.length ? ' · ' + l.slice(0, 3).map((x) => formaterDateCourte(x.date)).join(', ') : '');
  readonly dh = formaterDateHeure;
}
