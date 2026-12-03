import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modale } from '@shared/ui/modale';
import { Bandeau, EtatVide, Statut } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { imprimer } from '@shared/export/export';
import { formaterDate } from '@shared/utils/format';
import { messageErreur } from '@shared/utils/erreurs';
import { ElevesApi } from '../../data-access/api/eleves-api';
import { FicheEleve } from '../../data-access/stores/fiche-eleve';
import { Referentiel } from '../../data-access/stores/referentiel';
import { Utilisateur } from '../../data-access/stores/utilisateur';
import { TYPES_DOCUMENT } from '../../util-modeles/libelles';
import { TypeDocument } from '../../util-modeles/modeles';

@Component({
  selector: 'kb-fiche-documents',
  imports: [Statut, Bandeau, Modale, FormsModule, EtatVide],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (f(); as fi) {
      <div class="page">
        <div class="between">
          <h2 class="h" style="margin:0">Dossier administratif</h2>
          <div class="cluster">
            <button type="button" class="btn" (click)="certificat()">Générer le certificat de scolarité</button>
            @if (peutGerer()) {
              <button type="button" class="btn p" (click)="ouvrir.set(true)">Ajouter un document</button>
            }
          </div>
        </div>
        @if (fi.piecesManquantes.length) {
          <kb-bandeau ton="alerte">Pièces à fournir : {{ fi.piecesManquantes.join(', ') }}.</kb-bandeau>
        }
        <div class="card" style="padding:0;overflow:auto">
          <table class="tbl">
            <thead><tr><th>Document</th><th>Ajouté le</th><th>Validité</th><th>Statut</th></tr></thead>
            <tbody>
              @for (d of fi.documents; track d.id) {
                <tr>
                  <td><strong>{{ d.nom }}</strong></td>
                  <td>{{ date(d.dateReception) }}</td>
                  <td>{{ d.dateExpiration ? 'Expire le ' + date(d.dateExpiration) : 'Permanent' }}</td>
                  <td>
                    @switch (d.statut) {
                      @case ('expire') { <kb-statut libelle="Expiré" ton="danger" /> }
                      @case ('expire_bientot') { <kb-statut libelle="Expire bientôt" ton="alerte" /> }
                      @default { <kb-statut libelle="Validé" ton="succes" /> }
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="4"><kb-etat-vide icone="fichier" titre="Aucun document" texte="Ajoutez les pièces du dossier d'inscription." /></td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    @if (apercu() && f(); as fi) {
      <kb-modale titre="Certificat de scolarité" largeur="760px" (fermer)="apercu.set(false)">
        <div class="zone-impression" style="padding:32px;font-family:var(--kb-police)">
          <h1 style="text-align:center;margin:0 0 4px">Certificat de scolarité</h1>
          <p style="text-align:center;color:var(--kb-texte-3);margin:0">{{ etablissement()?.nom }}</p>
          <p style="margin-top:36px;line-height:1.9">La direction certifie que <strong>{{ fi.eleve.prenom }} {{ fi.eleve.nom }}</strong>, né(e) le {{ date(fi.eleve.dateNaissance) }} à {{ fi.eleve.lieuNaissance }},
            matricule <strong>{{ fi.eleve.matricule }}</strong>, est régulièrement inscrit(e) en <strong>{{ fi.classe?.nom ?? '—' }}</strong> pour l'année scolaire {{ annee()?.libelle }}.</p>
          <p style="margin-top:48px">Fait le {{ date(aujourdhui()) }}</p>
          <p style="margin-top:48px">La direction</p>
        </div>
        <div kbPied>
          <button type="button" class="btn" (click)="apercu.set(false)">Fermer</button>
          <button type="button" class="btn p" (click)="imprimerCertificat()">Imprimer</button>
        </div>
      </kb-modale>
    }

    @if (ouvrir()) {
      <kb-modale titre="Ajouter un document" (fermer)="ouvrir.set(false)">
        <label style="display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px;margin-bottom:12px">Type
          <select class="inp" [ngModel]="type()" (ngModelChange)="type.set($event)">
            @for (t of types; track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }
          </select>
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px;margin-bottom:12px">Intitulé
          <input class="inp" [ngModel]="nom()" (ngModelChange)="nom.set($event)" [placeholder]="types2[type()]" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px">Date d'expiration (facultatif)
          <input class="inp" type="date" [ngModel]="expiration()" (ngModelChange)="expiration.set($event)" />
        </label>
        @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
        <div kbPied>
          <button type="button" class="btn" (click)="ouvrir.set(false)">Annuler</button>
          <button type="button" class="btn p" (click)="ajouter()">Ajouter</button>
        </div>
      </kb-modale>
    }
  `,
})
export class OngletDocuments {
  private readonly store = inject(FicheEleve);
  private readonly api = inject(ElevesApi);
  private readonly toasts = inject(Toasts);
  private readonly utilisateur = inject(Utilisateur);
  private readonly referentiel = inject(Referentiel);
  readonly f = this.store.fiche;
  readonly date = formaterDate;
  readonly ouvrir = signal(false);
  readonly type = signal<TypeDocument>('acte_naissance');
  readonly nom = signal('');
  readonly expiration = signal('');
  readonly erreur = signal<string | null>(null);
  readonly apercu = signal(false);
  readonly etablissement = this.referentiel.etablissement;
  readonly annee = this.referentiel.annee;
  readonly aujourdhui = this.referentiel.aujourdhui;
  readonly types = Object.entries(TYPES_DOCUMENT);
  readonly types2 = TYPES_DOCUMENT;
  readonly peutGerer = computed(() => this.utilisateur.peut('eleves', 'gerer', this.store.classe()?.cycle ?? 'global'));

  ajouter(): void {
    const e = this.store.eleve()!;
    const nom = this.nom().trim() || TYPES_DOCUMENT[this.type()];
    this.api.ajouterDocument(e.id, { type: this.type(), nom, dateExpiration: this.expiration() || undefined }).subscribe({
      next: () => {
        this.ouvrir.set(false);
        this.nom.set('');
        this.toasts.succes('Document ajouté');
        this.store.charger(e.id);
      },
      error: (err) => this.erreur.set(messageErreur(err)),
    });
  }

  certificat(): void {
    this.apercu.set(true);
  }
  imprimerCertificat(): void {
    imprimer(true);
  }
}
