import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { CelluleDef, ColonneTable, DataTable, PastilleFiltre } from '@shared/ui/data-table';
import { Modale } from '@shared/ui/modale';
import { Bandeau, Kpi, PageHeader, Statut } from '@shared/ui/petits-composants';
import { FormsModule } from '@angular/forms';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate } from '@shared/utils/format';
import { OrientationApi } from '../../data-access/api/orientation-api';
import { EspaceCode, estEspace } from '../../util-modeles/cycles';
import { CandidatDto, OrientationDto, VoeuxDto } from '../../util-modeles/dto';

/** Orientation (vœux, avis du conseil) et candidats aux examens DEF et Bac (SFD § 5.11). */
@Component({
  selector: 'kb-orientation-examens',
  imports: [DataTable, CelluleDef, PageHeader, Kpi, Statut, Bandeau, Modale, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.ch { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; } .ch .inp { width: 100%; box-sizing: border-box; font-weight: 400; } .oui { display: inline-flex; gap: 6px; align-items: center; }`,
  template: `
    <kb-page-header titre="Orientation et examens" sousTitre="Candidats au DEF et au baccalauréat, vœux d'orientation et avis du conseil" />
    <nav class="tabs" aria-label="Rubriques">
      <button type="button" [class.actif]="onglet() === 'examens'" [attr.aria-selected]="onglet() === 'examens'" (click)="onglet.set('examens')">Candidats aux examens</button>
      <button type="button" [class.actif]="onglet() === 'voeux'" [attr.aria-selected]="onglet() === 'voeux'" (click)="onglet.set('voeux')">Vœux d'orientation</button>
    </nav>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      @if (d(); as d) {
        @if (onglet() === 'examens') {
          <div class="grid-4">
            <kb-kpi titre="Candidats" [valeur]="d.candidats.length" />
            <kb-kpi titre="Dossiers complets" [valeur]="complets()" [ton]="complets() < d.candidats.length ? 'alerte' : 'succes'" />
            <kb-kpi titre="Identités vérifiées" [valeur]="verifies()" />
            <kb-kpi titre="Admis" [valeur]="admis()" ton="succes" />
          </div>
          <kb-data-table [lignes]="d.candidats" [colonnes]="colCandidats" [cle]="cleC" legende="Candidats aux examens" placeholder="Nom, classe" [texteRecherche]="texteC" [pastilles]="pastillesC" exportNom="candidats-examens" etatCle="candidats" videTitre="Aucun candidat">
            <ng-template kbCellule="dossier" let-c><label class="oui"><input type="checkbox" [checked]="c.dossierComplet" [disabled]="!d.peutGerer" (change)="maj(c, { dossierComplet: $any($event.target).checked })" /> {{ c.dossierComplet ? 'Complet' : 'Incomplet' }}</label></ng-template>
            <ng-template kbCellule="identite" let-c><label class="oui"><input type="checkbox" [checked]="c.identiteVerifiee" [disabled]="!d.peutGerer" (change)="maj(c, { identiteVerifiee: $any($event.target).checked })" /> {{ c.identiteVerifiee ? 'Vérifiée' : 'À vérifier' }}</label></ng-template>
            <ng-template kbCellule="resultat" let-c>
              @if (d.peutGerer) {
                <select class="inp" [attr.aria-label]="'Résultat de ' + c.nom" [ngModel]="c.resultat ?? ''" (ngModelChange)="maj(c, { resultat: $event || null })" style="width:auto">
                  <option value="">En attente</option><option value="admis">Admis(e)</option><option value="ajourne">Ajourné(e)</option>
                </select>
              } @else { {{ c.resultat ?? 'En attente' }} }
            </ng-template>
          </kb-data-table>
        } @else {
          <kb-data-table [lignes]="d.voeux" [colonnes]="colVoeux" [cle]="cleV" legende="Vœux d'orientation" placeholder="Élève, classe" [texteRecherche]="texteV" [pastilles]="pastillesV" exportNom="voeux-orientation" etatCle="voeux" videTitre="Aucune fiche de vœux">
            <ng-template kbCellule="etat" let-v>@if (v.voeux.length) { <kb-statut [libelle]="'Répondu le ' + date(v.repondule)" ton="succes" /> } @else { <kb-statut libelle="Sans réponse" ton="alerte" /> }</ng-template>
            <ng-template kbCellule="voeux" let-v>{{ v.voeux.join(' · ') || '—' }}</ng-template>
            <ng-template kbCellule="avis" let-v>{{ v.avisConseil || '—' }}</ng-template>
            <ng-template kbCellule="action" let-v>@if (d.peutGerer && v.voeux.length) { <button type="button" class="btn sm" (click)="ouvrirAvis(v)">Avis du conseil</button> }</ng-template>
          </kb-data-table>
        }
      }
    </div>
    @if (avis(); as v) {
      <kb-modale [titre]="'Avis du conseil · ' + v.nom" (fermer)="avis.set(null)">
        <p class="k">Vœux : {{ v.voeux.join(' · ') }}</p>
        <label class="ch">Avis du conseil d'orientation<textarea class="inp" style="min-height:90px" [ngModel]="texteAvis()" (ngModelChange)="texteAvis.set($event)"></textarea></label>
        <div kbPied><button type="button" class="btn" (click)="avis.set(null)">Annuler</button><button type="button" class="btn p" (click)="enregistrerAvis(v)">Enregistrer</button></div>
      </kb-modale>
    }
  `,
})
export class OrientationExamens {
  private readonly api = inject(OrientationApi);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  readonly espace = toSignal(this.route.paramMap.pipe(map((p) => (estEspace(p.get('espace')) ? (p.get('espace') as EspaceCode) : 'global'))), { initialValue: 'global' as EspaceCode });
  readonly d = signal<OrientationDto | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly onglet = signal<'examens' | 'voeux'>('examens');
  readonly avis = signal<VoeuxDto | null>(null);
  readonly texteAvis = signal('');
  readonly date = (v?: string) => (v ? formaterDate(v) : '');
  readonly complets = computed(() => this.d()?.candidats.filter((c) => c.dossierComplet).length ?? 0);
  readonly verifies = computed(() => this.d()?.candidats.filter((c) => c.identiteVerifiee).length ?? 0);
  readonly admis = computed(() => this.d()?.candidats.filter((c) => c.resultat === 'admis').length ?? 0);
  readonly cleC = (c: CandidatDto) => c.id;
  readonly texteC = (c: CandidatDto) => `${c.nom} ${c.classeNom} ${c.examen}`;
  readonly pastillesC: PastilleFiltre<CandidatDto>[] = [
    { cle: 'incomplets', libelle: 'Dossier incomplet', test: (c) => !c.dossierComplet },
    { cle: 'def', libelle: 'DEF', test: (c) => c.examen === 'DEF' },
    { cle: 'bac', libelle: 'Bac', test: (c) => c.examen === 'Bac' },
  ];
  readonly colCandidats: ColonneTable<CandidatDto>[] = [
    { cle: 'nom', titre: 'Élève', tri: (c) => c.nom, texte: (c) => c.nom, fixe: true },
    { cle: 'classe', titre: 'Classe', tri: (c) => c.classeNom, texte: (c) => c.classeNom },
    { cle: 'examen', titre: 'Examen', tri: (c) => c.examen, texte: (c) => c.examen },
    { cle: 'dossier', titre: 'Dossier', export: (c) => (c.dossierComplet ? 'Complet' : 'Incomplet') },
    { cle: 'identite', titre: 'Identité', export: (c) => (c.identiteVerifiee ? 'Vérifiée' : 'À vérifier') },
    { cle: 'resultat', titre: 'Résultat', tri: (c) => c.resultat ?? '', export: (c) => c.resultat ?? '' },
  ];
  readonly cleV = (v: VoeuxDto) => v.eleveId;
  readonly texteV = (v: VoeuxDto) => `${v.nom} ${v.classeNom} ${v.voeux.join(' ')}`;
  readonly pastillesV: PastilleFiltre<VoeuxDto>[] = [{ cle: 'sansreponse', libelle: 'Sans réponse', test: (v) => !v.voeux.length }];
  readonly colVoeux: ColonneTable<VoeuxDto>[] = [
    { cle: 'nom', titre: 'Élève', tri: (v) => v.nom, texte: (v) => v.nom, fixe: true },
    { cle: 'classe', titre: 'Classe', tri: (v) => v.classeNom, texte: (v) => v.classeNom },
    { cle: 'etat', titre: 'Réponse', tri: (v) => v.repondule ?? '', texte: (v) => (v.voeux.length ? 'Répondu' : 'Sans réponse') },
    { cle: 'voeux', titre: 'Vœux', texte: (v) => v.voeux.join(' · ') },
    { cle: 'avis', titre: 'Avis du conseil', texte: (v) => v.avisConseil ?? '' },
    { cle: 'action', titre: '', fixe: true, export: () => '' },
  ];

  constructor() {
    effect(() => {
      const e = this.espace();
      untracked(() => this.api.liste(e).subscribe({ next: (d) => this.d.set(d), error: (err) => this.erreur.set(messageErreur(err)) }));
    });
  }
  maj(c: CandidatDto, corps: { dossierComplet?: boolean; identiteVerifiee?: boolean; resultat?: 'admis' | 'ajourne' | null }): void {
    this.erreur.set(null);
    this.api.majCandidat(c.id, corps).subscribe({
      next: (r) => this.d.update((d) => (d ? { ...d, candidats: d.candidats.map((x) => (x.id === r.id ? r : x)) } : d)),
      error: (e) => {
        this.erreur.set(messageErreur(e));
        this.api.liste(this.espace()).subscribe((d) => this.d.set(d));
      },
    });
  }
  ouvrirAvis(v: VoeuxDto): void {
    this.texteAvis.set(v.avisConseil ?? '');
    this.avis.set(v);
  }
  enregistrerAvis(v: VoeuxDto): void {
    this.api.avis(v.eleveId, this.texteAvis()).subscribe({
      next: (r) => {
        this.d.update((d) => (d ? { ...d, voeux: d.voeux.map((x) => (x.eleveId === r.eleveId ? r : x)) } : d));
        this.avis.set(null);
        this.toasts.succes('Avis enregistré');
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
