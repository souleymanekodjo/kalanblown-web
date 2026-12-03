import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { exporterExcel, imprimer } from '@shared/export/export';
import { Bandeau, CyclePastille, EtatVide, Kpi, PageHeader, Progress } from '@shared/ui/petits-composants';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterMontant, formaterNombre, pluriel } from '@shared/utils/format';
import { RapportsApi } from '../../data-access/api/rapports-api';
import { espaceDeRoute } from '../../data-access/stores/finances-etat';
import { libelleCycle } from '../../util-modeles/cycles';
import { RapportAcademiqueDto, RapportEffectifsDto, RapportFinancesDto, RapportPresenceDto } from '../../util-modeles/dto';

type Onglet = 'academique' | 'presence' | 'finances' | 'effectifs';
const ONGLETS: { id: Onglet; libelle: string }[] = [
  { id: 'academique', libelle: 'Académique' },
  { id: 'presence', libelle: 'Présence' },
  { id: 'finances', libelle: 'Finances' },
  { id: 'effectifs', libelle: 'Effectifs' },
];

/** Rapports de l'établissement : académique, présence, finances, effectifs, avec export Excel et PDF (SFD § 5.14). */
@Component({
  selector: 'kb-rapports',
  imports: [RouterLink, Bandeau, CyclePastille, EtatVide, Kpi, PageHeader, Progress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .onglets { display: flex; gap: 4px; border-bottom: 1px solid var(--kb-separateur); margin-bottom: 4px; }
    .onglets button { padding: 10px 14px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--kb-texte-2); font: inherit; font-weight: 500; cursor: pointer; }
    .onglets button.on { color: var(--kb-primaire); border-color: var(--kb-primaire); font-weight: 600; }
    .num { font-variant-numeric: tabular-nums; text-align: right; }
    .barre { display: grid; grid-template-columns: minmax(0, 260px) 1fr 70px; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--kb-separateur); }
    .barre:last-child { border-bottom: 0; }
    .duo { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; align-items: start; }
    @media (max-width: 1000px) { .duo { grid-template-columns: 1fr; } .barre { grid-template-columns: 1fr 1fr 60px; } }
    kb-progress { display: block; width: 100%; } .barre .num { white-space: nowrap; } select.inp { width: auto; min-width: 150px; }
    .alerte { color: var(--kb-danger); font-weight: 600; }
  `,
  template: `
    <kb-page-header titre="Rapports" [sousTitre]="sousTitre()">
      <select class="inp" aria-label="Période" [value]="periodeId()" (change)="periodeId.set($any($event.target).value)">
        @for (p of periodes(); track p.id) { <option [value]="p.id" [selected]="p.id === periodeId()">{{ p.libelle }}</option> }
      </select>
      @if (peutExporter()) {
        <button type="button" class="btn" (click)="excel()">Exporter Excel</button>
        <button type="button" class="btn" (click)="pdf()">Exporter PDF</button>
      }
    </kb-page-header>
    <div class="page">
      @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
      <nav class="onglets" aria-label="Rapports">
        @for (o of onglets; track o.id) {
          <button type="button" [class.on]="onglet() === o.id" [attr.aria-current]="onglet() === o.id ? 'page' : null" (click)="onglet.set(o.id)">{{ o.libelle }}</button>
        }
      </nav>

      <div class="zone-impression">
      @switch (onglet()) {
        @case ('academique') {
          @if (acad(); as r) {
            <div class="grid-4">
              <kb-kpi titre="Taux de réussite" [valeur]="pct(r.tauxReussite)" [detail]="'élèves à ' + r.seuilReussite + '/20 ou plus'" [ton]="r.tauxReussite === null ? 'neutre' : r.tauxReussite >= 70 ? 'succes' : 'alerte'" />
              <kb-kpi titre="Moyenne de l'établissement" [valeur]="r.moyenneEtablissement === null ? '—' : nombre(r.moyenneEtablissement, 1)" detail="sur 20, élèves notés" />
              <kb-kpi titre="Élèves en difficulté" [valeur]="r.enDifficulte" detail="moyenne sous 8 ou deux matières sous 8" [ton]="r.enDifficulte ? 'alerte' : 'succes'" />
            </div>
            <div class="duo">
              <section class="card">
                <h2 class="h">Moyenne par cycle et par classe</h2>
                @for (l of r.lignes; track l.classeId) {
                  <div class="barre">
                    <span><kb-cycle [code]="l.cycle" [libelle]="cyc(l.cycle)" /> <strong>{{ l.classeNom }}</strong></span>
                    @if (l.moyenne !== null) {
                      <kb-progress [pourcent]="l.moyenne * 5" [valeur]="false" />
                      <span class="num"><strong>{{ nombre(l.moyenne, 1) }}</strong></span>
                    } @else if (l.acquis !== null) {
                      <kb-progress [pourcent]="l.acquis" [valeur]="false" />
                      <span class="num"><strong>{{ l.acquis }} %</strong> <span class="k">acquis</span></span>
                    } @else {
                      <span class="k">Suivi par domaine et par journal</span>
                      <span class="num">—</span>
                    }
                  </div>
                }
                @if (aCreche()) { <p class="k">La crèche n'a pas de moyenne : son suivi se fait par domaine et par journal. La maternelle affiche la part de domaines acquis.</p> }
              </section>
              <section class="card" style="padding:0">
                <h2 class="h" style="padding:16px 20px 0">Élèves à suivre</h2>
                @if (r.aSuivre.length) {
                  <table class="tbl">
                    <thead><tr><th>Élève</th><th>Classe</th><th class="num">Moyenne</th></tr></thead>
                    <tbody>
                      @for (e of r.aSuivre.slice(0, 8); track e.eleveId) {
                        <tr><td><a [routerLink]="['/', espace(), 'eleves', e.eleveId, 'scolarite']" class="strong">{{ e.eleveNom }}</a></td><td>{{ e.classeNom }}</td><td class="num" [class.alerte]="(e.moyenne ?? 20) < 8">{{ nombre(e.moyenne, 1) }}</td></tr>
                      }
                    </tbody>
                  </table>
                  <p class="k" style="padding:0 20px 16px">Liste complète : {{ pluriel(r.aSuivre.length, 'élève') }}. L'export Excel la contient en entier.</p>
                } @else { <kb-etat-vide titre="Aucun élève en difficulté" texte="Aucune moyenne sous 8 sur la période." /> }
              </section>
            </div>
          }
        }
        @case ('presence') {
          @if (pres(); as r) {
            <div class="grid-4">
              <kb-kpi titre="Taux de présence" [valeur]="pct(r.tauxGlobal)" detail="jours d'appel validés de la période" [ton]="r.tauxGlobal === null ? 'neutre' : r.tauxGlobal >= 90 ? 'succes' : 'alerte'" />
              <kb-kpi titre="Absences" [valeur]="r.absences" detail="élève-jours" />
              <kb-kpi titre="Non justifiées" [valeur]="r.nonJustifiees" detail="sans justificatif accepté" [ton]="r.nonJustifiees ? 'alerte' : 'succes'" />
              <kb-kpi titre="Retards" [valeur]="r.retards" detail="arrivées après l'heure" />
            </div>
            <div class="duo">
              <section class="card" style="padding:0">
                <h2 class="h" style="padding:16px 20px 0">Présence par classe</h2>
                <table class="tbl">
                  <thead><tr><th>Classe</th><th class="num">Effectif</th><th class="num">Jours d'appel</th><th class="num">Absences</th><th class="num">Non just.</th><th class="num">Taux</th></tr></thead>
                  <tbody>
                    @for (l of r.lignes; track l.classeId) {
                      <tr><td><kb-cycle [code]="l.cycle" [libelle]="cyc(l.cycle)" /> <a [routerLink]="['/', espace(), 'classes', l.classeId]" class="strong">{{ l.classeNom }}</a></td><td class="num">{{ l.effectif }}</td><td class="num">{{ l.jours }}</td><td class="num">{{ l.absences }}</td><td class="num">{{ l.nonJustifiees }}</td><td class="num" [class.alerte]="(l.taux ?? 100) < 85">{{ pct(l.taux) }}</td></tr>
                    }
                  </tbody>
                </table>
              </section>
              <section class="card" style="padding:0">
                <h2 class="h" style="padding:16px 20px 0">Élèves les plus absents</h2>
                @if (r.eleves.length) {
                  <table class="tbl">
                    <thead><tr><th>Élève</th><th>Classe</th><th class="num">Abs.</th><th class="num">Non just.</th></tr></thead>
                    <tbody>
                      @for (e of r.eleves.slice(0, 8); track e.eleveId) {
                        <tr><td><a [routerLink]="['/', espace(), 'eleves', e.eleveId, 'presence']" class="strong">{{ e.eleveNom }}</a></td><td>{{ e.classeNom }}</td><td class="num">{{ e.absences }}</td><td class="num" [class.alerte]="e.nonJustifiees > 2">{{ e.nonJustifiees }}</td></tr>
                      }
                    </tbody>
                  </table>
                } @else { <kb-etat-vide titre="Aucune absence" texte="Aucune absence enregistrée sur la période." /> }
              </section>
            </div>
          }
        }
        @case ('finances') {
          @if (fin(); as r) {
            <div class="grid-4">
              <kb-kpi titre="Attendu sur l'année" [valeur]="montant(r.attendu)" detail="frais nets de remises" />
              <kb-kpi titre="Encaissé" [valeur]="montant(r.encaisse)" [detail]="pct(r.taux) + ' de l\\'attendu'" ton="succes" />
              <kb-kpi titre="Impayés échus" [valeur]="montant(r.echu)" detail="échéances dépassées de plus de 15 jours" [ton]="r.echu ? 'alerte' : 'succes'" />
            </div>
            <div class="duo">
              <section class="card" style="padding:0">
                <h2 class="h" style="padding:16px 20px 0">Recouvrement par cycle</h2>
                <table class="tbl">
                  <thead><tr><th>Cycle</th><th class="num">Élèves</th><th class="num">Attendu</th><th class="num">Encaissé</th><th class="num">Reste dû</th><th class="num">Taux</th></tr></thead>
                  <tbody>
                    @for (l of r.parCycle; track l.cycle) {
                      <tr><td><kb-cycle [code]="l.cycle" [libelle]="cyc(l.cycle)" /></td><td class="num">{{ l.eleves }}</td><td class="num">{{ montant(l.attendu, false) }}</td><td class="num">{{ montant(l.encaisse, false) }}</td><td class="num" [class.alerte]="l.echu > 0">{{ montant(l.reste, false) }}</td><td class="num">{{ pct(l.taux) }}</td></tr>
                    }
                  </tbody>
                </table>
              </section>
              <section class="card" style="padding:0">
                <h2 class="h" style="padding:16px 20px 0">Encaissements de la période par mode</h2>
                @if (r.parMode.length) {
                  <table class="tbl">
                    <thead><tr><th>Mode</th><th class="num">Paiements</th><th class="num">Montant</th></tr></thead>
                    <tbody>@for (m of r.parMode; track m.mode) { <tr><td>{{ m.libelle }}</td><td class="num">{{ m.nombre }}</td><td class="num">{{ montant(m.montant, false) }}</td></tr> }</tbody>
                  </table>
                } @else { <kb-etat-vide titre="Aucun encaissement" texte="Aucun paiement validé sur la période." /> }
              </section>
            </div>
          } @else if (!erreur()) { <p class="k">Chargement…</p> }
        }
        @case ('effectifs') {
          @if (eff(); as r) {
            <div class="grid-4">
              <kb-kpi titre="Élèves inscrits" [valeur]="r.eleves" detail="année en cours" />
              <kb-kpi titre="Filles / garçons" [valeur]="r.filles + ' / ' + r.garcons" [detail]="pct(r.eleves ? (r.filles / r.eleves) * 100 : null) + ' de filles'" />
              <kb-kpi titre="Nouveaux inscrits" [valeur]="r.nouveaux" detail="depuis la rentrée" />
              <kb-kpi titre="Places libres" [valeur]="r.placesLibres" detail="selon la capacité des classes" />
            </div>
            <section class="card" style="padding:0">
              <h2 class="h" style="padding:16px 20px 0">Effectifs par classe</h2>
              <table class="tbl">
                <thead><tr><th>Classe</th><th class="num">Effectif</th><th class="num">Filles</th><th class="num">Garçons</th><th class="num">Capacité</th><th>Remplissage</th><th class="num">Nouveaux</th></tr></thead>
                <tbody>
                  @for (l of r.lignes; track l.classeId) {
                    <tr><td><kb-cycle [code]="l.cycle" [libelle]="cyc(l.cycle)" /> <a [routerLink]="['/', espace(), 'classes', l.classeId]" class="strong">{{ l.classeNom }}</a></td><td class="num">{{ l.effectif }}</td><td class="num">{{ l.filles }}</td><td class="num">{{ l.garcons }}</td><td class="num">{{ l.capacite }}</td><td style="min-width:140px"><kb-progress [pourcent]="l.remplissage" /></td><td class="num">{{ l.nouveaux }}</td></tr>
                  }
                </tbody>
              </table>
            </section>
          }
        }
      }
      </div>
    </div>
  `,
})
export class Rapports {
  private readonly api = inject(RapportsApi);
  readonly espace = espaceDeRoute();
  readonly onglets = ONGLETS;
  readonly onglet = signal<Onglet>('academique');
  readonly periodeId = signal<string>('');
  readonly erreur = signal<string | null>(null);
  readonly acad = signal<RapportAcademiqueDto | null>(null);
  readonly pres = signal<RapportPresenceDto | null>(null);
  readonly fin = signal<RapportFinancesDto | null>(null);
  readonly eff = signal<RapportEffectifsDto | null>(null);
  readonly montant = formaterMontant;
  readonly nombre = formaterNombre;
  readonly pluriel = pluriel;
  readonly cyc = (c: string) => libelleCycle(c);
  readonly pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${formaterNombre(v, 1)} %`);

  private readonly courant = computed(() => {
    switch (this.onglet()) {
      case 'academique': return this.acad();
      case 'presence': return this.pres();
      case 'finances': return this.fin();
      default: return this.eff();
    }
  });
  readonly periodes = computed(() => this.courant()?.periodes ?? this.acad()?.periodes ?? []);
  readonly peutExporter = computed(() => !!this.courant()?.peutExporter);
  readonly aCreche = computed(() => !!this.acad()?.lignes.some((l) => l.cycle === 'creche' || l.cycle === 'maternelle'));
  readonly sousTitre = computed(() => {
    const p = this.courant()?.periode;
    const n = this.courant()?.cycles.length ?? 0;
    return `${p?.libelle ?? ''} · ${n === 5 ? 'tous les cycles' : (this.courant()?.cycles ?? []).map((c) => libelleCycle(c)).join(', ')}`;
  });

  constructor() {
    effect(() => {
      const e = this.espace();
      const o = this.onglet();
      const p = this.periodeId() || undefined;
      untracked(() => {
        this.erreur.set(null);
        const recu = <T extends { periode: { id: string } }>(set: (x: T) => void) => ({
          next: (x: T) => { set(x); if (!this.periodeId()) this.periodeId.set(x.periode.id); },
          error: (err: unknown) => this.erreur.set(messageErreur(err)),
        });
        if (o === 'academique') this.api.academique(e, p).subscribe(recu((x) => this.acad.set(x)));
        else if (o === 'presence') this.api.presence(e, p).subscribe(recu((x) => this.pres.set(x)));
        else if (o === 'finances') this.api.finances(e, p).subscribe(recu((x) => this.fin.set(x)));
        else this.api.effectifs(e, p).subscribe(recu((x) => this.eff.set(x)));
      });
    });
  }

  excel(): void {
    const nom = `rapport-${this.onglet()}-${this.courant()?.periode.libelle ?? ''}`.replace(/\s+/g, '-').toLowerCase();
    const a = this.acad(), p = this.pres(), f = this.fin(), e = this.eff();
    switch (this.onglet()) {
      case 'academique':
        if (a) {
          exporterExcel(nom, ['Classe', 'Cycle', 'Effectif', 'Moyenne /20', 'Taux de réussite %', 'Domaines acquis %'], a.lignes.map((l) => [l.classeNom, libelleCycle(l.cycle), l.effectif, l.moyenne ?? '', l.tauxReussite === null ? '' : Math.round(l.tauxReussite), l.acquis ?? '']), 'Moyennes');
        }
        break;
      case 'presence':
        if (p) exporterExcel(nom, ['Classe', 'Cycle', 'Effectif', 'Jours d\'appel', 'Absences', 'Non justifiées', 'Retards', 'Taux %'], p.lignes.map((l) => [l.classeNom, libelleCycle(l.cycle), l.effectif, l.jours, l.absences, l.nonJustifiees, l.retards, l.taux ?? '']), 'Présence');
        break;
      case 'finances':
        if (f) exporterExcel(nom, ['Cycle', 'Élèves', 'Attendu (F CFA)', 'Encaissé (F CFA)', 'Reste dû (F CFA)', 'Impayés échus (F CFA)', 'Taux %'], f.parCycle.map((l) => [libelleCycle(l.cycle), l.eleves, l.attendu, l.encaisse, l.reste, l.echu, l.taux ?? '']), 'Finances');
        break;
      default:
        if (e) exporterExcel(nom, ['Classe', 'Cycle', 'Effectif', 'Filles', 'Garçons', 'Capacité', 'Remplissage %', 'Nouveaux'], e.lignes.map((l) => [l.classeNom, libelleCycle(l.cycle), l.effectif, l.filles, l.garcons, l.capacite, l.remplissage, l.nouveaux]), 'Effectifs');
    }
    if (this.onglet() === 'academique' && a && a.aSuivre.length) {
      exporterExcel(nom + '-eleves-a-suivre', ['Élève', 'Classe', 'Moyenne', 'Matières sous 8'], a.aSuivre.map((x) => [x.eleveNom, x.classeNom, x.moyenne ?? '', x.matieresFaibles]), 'Élèves à suivre');
    }
  }

  pdf(): void {
    imprimer(true);
  }
}
