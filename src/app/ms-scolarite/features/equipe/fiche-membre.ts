import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Bandeau, CyclePastille, EtatVide, PageHeader, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterTelephone } from '@shared/utils/format';
import { EquipeApi } from '../../data-access/api/equipe-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { libelleCycle } from '../../util-modeles/cycles';
import { FicheMembreDto } from '../../util-modeles/dto';

const STATUTS = { actif: { libelle: 'Actif', ton: 'succes' as const }, invitation: { libelle: 'Invitation envoyée', ton: 'info' as const }, suspendu: { libelle: 'Suspendu', ton: 'danger' as const } };
const NIVEAUX: Record<string, { libelle: string; ton: 'succes' | 'info' | 'neutre' }> = { gerer: { libelle: 'Gérer', ton: 'succes' }, consulter: { libelle: 'Consulter', ton: 'info' }, aucun: { libelle: 'Aucun', ton: 'neutre' } };
type Onglet = 'acces' | 'classes' | 'activite' | 'securite';

/** Fiche d'un membre : droits par cycle, ajustements, classes, activité, sécurité (SFD § 4.3 et § 5.17). */
@Component({
  selector: 'kb-fiche-membre',
  imports: [PageHeader, Statut, CyclePastille, EtatVide, Bandeau, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `

    dl { display: grid; grid-template-columns: 170px 1fr; gap: 8px 12px; margin: 0; } dt { color: var(--kb-texte-3); font-size: 13px; } dd { margin: 0; }
    .mat { overflow-x: auto; } table { border-collapse: collapse; width: 100%; } th, td { padding: 8px 10px; border-bottom: 1px solid var(--kb-separateur); text-align: left; font-size: 13px; } th { font-size: 12px; color: var(--kb-texte-3); }
    .aj { background: var(--kb-alerte-doux); }
    .li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--kb-separateur); } .li:last-child { border-bottom: 0; }
  `,
  template: `
    @if (f(); as f) {
      <kb-page-header [titre]="f.membre.prenom + ' ' + f.membre.nom" [sousTitre]="f.membre.fonctionLibelle + ' · ' + cyclesTexte()">
        <a class="btn" [routerLink]="['/', espace(), 'equipe']">Retour à l'équipe</a>
        @if (f.peutModifier) {
          @if (f.membre.statut === 'suspendu') { <button type="button" class="btn" (click)="agir('reactiver')">Rétablir l'accès</button> }
          @else { <button type="button" class="btn" [disabled]="f.dernierDirection" (click)="agir('suspendre')">Suspendre l'accès</button> }
        }
      </kb-page-header>
      <div class="page">
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        @if (f.estMoi) { <kb-bandeau ton="info">C'est votre propre compte : vous ne pouvez pas modifier vos droits ni suspendre votre accès.</kb-bandeau> }
        <nav class="tabs" aria-label="Fiche du membre">
          @for (o of onglets; track o.code) { <button type="button" [class.actif]="onglet() === o.code" (click)="onglet.set(o.code)">{{ o.libelle }}{{ o.code === 'classes' ? ' (' + f.classes.length + ')' : '' }}</button> }
        </nav>

        @switch (onglet()) {
          @case ('acces') {
            <section class="card">
              <h2 class="h">Profil</h2>
              <dl>
                <dt>Téléphone</dt><dd>{{ tel(f.membre.telephone) }}</dd>
                @if (f.membre.email) { <dt>Courriel</dt><dd>{{ f.membre.email }}</dd> }
                <dt>Statut</dt><dd><kb-statut [libelle]="st[f.membre.statut].libelle" [ton]="st[f.membre.statut].ton" /></dd>
                <dt>Dernière connexion</dt><dd>{{ f.membre.derniereConnexion ? date(f.membre.derniereConnexion) + ' · ' + f.membre.derniereConnexion.slice(11, 16) : 'Jamais' }}</dd>
                <dt>Compte créé</dt><dd>{{ date(f.membre.creeLe) }}</dd>
              </dl>
            </section>
            <section class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <div><h2 class="h" style="margin:0">Droits par cycle</h2><span class="k">Fonction « {{ f.fonction.libelle }} » · {{ f.membre.ajustements }} ajustement{{ f.membre.ajustements > 1 ? 's' : '' }}</span></div>
                @if (f.peutModifier) { <a class="btn" [routerLink]="['/', espace(), 'equipe', 'membres', id(), 'droits']">Modifier</a> }
              </div>
              @if (f.cycles.length) {
                <div class="mat">
                  <table>
                    <thead><tr><th>Domaine</th>@for (c of f.cycles; track c) { <th>{{ cyc(c) }}</th> }</tr></thead>
                    <tbody>
                      @for (l of f.matrice; track l.domaine) {
                        <tr><td><strong>{{ l.libelle }}</strong></td>@for (c of l.cycles; track c.cycle) { <td [class.aj]="c.ajuste"><kb-statut [libelle]="niv[c.niveau].libelle" [ton]="niv[c.niveau].ton" /></td> }</tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else { <kb-etat-vide icone="equipe" titre="Aucun cycle" texte="Ce membre n'a accès à aucun cycle." /> }
              @for (a of f.ajustements; track $index) { <p class="k" style="margin:10px 0 0"><strong>Ajustement :</strong> {{ a.libelle }} en « {{ niv[a.niveau].libelle }} » · {{ a.cycle }} · ajouté par {{ a.auteur }} le {{ date(a.date) }}.</p> }
            </section>
            <section class="card">
              <h2 class="h">Permissions détaillées</h2>
              @for (p of f.permissions; track p.code) {
                <div class="li"><span>{{ p.libelle }}</span><span class="k">{{ p.origine === 'ajout' ? 'Ajoutée pour ce membre' : p.origine === 'retrait' ? 'Retirée pour ce membre' : p.origine === 'fonction' ? 'Selon la fonction' : '—' }}</span><kb-statut [libelle]="p.actif ? 'Oui' : 'Non'" [ton]="p.actif ? 'succes' : 'neutre'" /></div>
              }
            </section>
          }
          @case ('classes') {
            <section class="card">
              <h2 class="h">Classes et espaces</h2>
              @for (c of f.classes; track $index) { <div class="li"><span><strong>{{ c.libelle }}</strong>{{ c.matiere ? ' · ' + c.matiere : '' }} · {{ c.role }}</span><kb-cycle [code]="c.cycle" [libelle]="cyc(c.cycle)" /></div> }
              @empty { <span class="k">Aucune classe affectée.</span> }
              <p class="k" style="margin-bottom:0"><strong>Espaces proposés :</strong> {{ f.espaces.join(', ') || 'aucun' }}</p>
            </section>
          }
          @case ('activite') {
            <section class="card">
              <h2 class="h">Activité récente</h2>
              @for (e of f.activite; track e.id) { <div class="li"><span><strong>{{ e.action }}</strong> · {{ e.objet }}{{ e.nouveau ? ' → ' + e.nouveau : '' }}</span><span class="k">{{ date(e.dateHeure) }} {{ e.dateHeure.slice(11, 16) }}</span></div> }
              @empty { <span class="k">Aucune activité enregistrée.</span> }
            </section>
          }
          @default {
            <section class="card">
              <h2 class="h">Sécurité</h2>
              <dl>
                <dt>Compte</dt><dd><kb-statut [libelle]="st[f.membre.statut].libelle" [ton]="st[f.membre.statut].ton" /></dd>
                <dt>Connexion</dt><dd>Téléphone ou courriel, avec mot de passe. Déconnexion automatique après 2 h d'inactivité.</dd>
              </dl>
              @if (f.peutModifier) {
                <div class="cluster" style="margin-top:14px">
                  @if (f.membre.statut === 'invitation') { <button type="button" class="btn" (click)="agir('invitation')">Renvoyer l'invitation par SMS</button> }
                  @if (f.membre.statut === 'suspendu') { <button type="button" class="btn p" (click)="agir('reactiver')">Rétablir l'accès</button> }
                  @else { <button type="button" class="btn" [disabled]="f.dernierDirection" (click)="agir('suspendre')">Suspendre l'accès</button> }
                </div>
                @if (f.dernierDirection) { <p class="k">C'est le dernier membre actif de la direction : il ne peut pas être suspendu.</p> }
              }
            </section>
          }
        }
      </div>

    } @else if (erreur()) {
      <div class="page"><kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau></div>
    }
  `,
})
export class FicheMembre {
  private readonly api = inject(EquipeApi);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });
  readonly espace = espaceDeRoute();
  readonly f = signal<FicheMembreDto | null>(null);
  readonly onglet = signal<Onglet>('acces');
  readonly erreur = signal<string | null>(null);
  readonly st = STATUTS;
  readonly niv = NIVEAUX;
  readonly cyc = libelleCycle;
  readonly date = formaterDate;
  readonly tel = formaterTelephone;
  readonly onglets: { code: Onglet; libelle: string }[] = [{ code: 'acces', libelle: 'Accès' }, { code: 'classes', libelle: 'Classes' }, { code: 'activite', libelle: 'Activité' }, { code: 'securite', libelle: 'Sécurité' }];
  readonly cyclesTexte = computed(() => this.f()?.cycles.map(libelleCycle).join(', ') || 'aucun cycle');
  constructor() {
    effect(() => {
      const id = this.id();
      if (!id) return;
      untracked(() => {
        this.charger(id);
      });
    });
  }

  private charger(id: string): void {
    this.api.fiche(id).subscribe({ next: (x) => this.f.set(x), error: (e) => this.erreur.set(messageErreur(e)) });
  }

  agir(action: 'suspendre' | 'reactiver' | 'invitation'): void {
    this.erreur.set(null);
    const id = this.id();
    const obs = action === 'suspendre' ? this.api.suspendre(id) : action === 'reactiver' ? this.api.reactiver(id) : this.api.renvoyerInvitation(id);
    obs.subscribe({
      next: (x) => {
        this.f.set(x);
        this.toasts.succes(action === 'suspendre' ? 'Accès suspendu' : action === 'reactiver' ? 'Accès rétabli' : 'Invitation renvoyée par SMS');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
