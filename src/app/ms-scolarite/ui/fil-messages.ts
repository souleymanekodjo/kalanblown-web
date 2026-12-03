import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bandeau, EtatVide } from '@shared/ui/petits-composants';
import { Toasts } from '@shared/ui/toasts';
import { messageErreur } from '@shared/utils/erreurs';
import { formaterDate, formaterTelephone } from '@shared/utils/format';
import { CommunicationApi } from '../data-access/api/communication-api';
import { FilMessagesDto, ModeleMessageDto } from '../util-modeles/dto';

const CANAUX = { app: 'Application', whatsapp: 'WhatsApp', sms: 'SMS' } as const;

/**
 * Fil de discussion école ↔ famille d'un élève (SFD § 5.14) : lecture, modèles de message, envoi.
 * Partagé entre le centre de communication et l'onglet Communication de la fiche élève.
 */
@Component({
  selector: 'kb-fil-messages',
  imports: [FormsModule, Bandeau, EtatVide],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    .contact { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid var(--kb-separateur); margin-bottom: 12px; }
    .fil { display: flex; flex-direction: column; gap: 10px; max-height: 380px; overflow: auto; padding: 4px 2px 8px; }
    .b { max-width: 78%; padding: 9px 13px; border-radius: 14px; font-size: 14px; line-height: 1.4; }
    .b .m { display: block; font-size: 11.5px; color: var(--kb-texte-3); margin-top: 4px; }
    .b.ecole { align-self: flex-end; background: var(--kb-primaire-doux); border-bottom-right-radius: 4px; }
    .b.famille { align-self: flex-start; background: var(--kb-fond-2, var(--kb-survol-ligne)); border-bottom-left-radius: 4px; }
    .pj { display: inline-block; margin-top: 4px; font-size: 12px; border: 1px solid var(--kb-bord); border-radius: 8px; padding: 2px 8px; }
    .composer { border-top: 1px solid var(--kb-separateur); margin-top: 10px; padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }
    textarea.inp { width: 100%; box-sizing: border-box; min-height: 64px; }
    .barre { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
    select.inp { width: auto; max-width: 230px; }
  `,
  template: `
    @if (erreur()) { <kb-bandeau ton="danger">{{ erreur() }}</kb-bandeau> }
    @if (f(); as f) {
      <div class="contact">
        @if (f.contact; as c) {
          <div><strong>{{ c.nom }}</strong>&nbsp;<span class="k">· {{ c.lien }} · {{ tel(c.telephone) }}</span><span class="k" style="display:block">Contact principal de {{ f.eleveNom }} · {{ c.aApplication ? 'application' : 'SMS' }}{{ c.canaux.includes('whatsapp') ? ' et WhatsApp' : '' }}</span></div>
        } @else { <span class="k">Aucun responsable enregistré.</span> }
        <span class="k">{{ f.classeNom }}</span>
      </div>
      <div class="fil" role="log" aria-label="Messages">
        @for (m of f.messages; track m.id) {
          <div class="b" [class.ecole]="m.sens === 'ecole'" [class.famille]="m.sens === 'famille'">
            {{ m.contenu }}
            @if (m.pieceJointe) { <span class="pj">📎 {{ m.pieceJointe }}</span> }
            <span class="m">{{ m.auteur }} · {{ date(m.dateHeure) }} {{ m.dateHeure.slice(11, 16) }} · {{ canaux[m.canal] }}@if (m.sens === 'ecole') { · {{ m.lu ? 'Lu' : 'Non lu' }} }</span>
          </div>
        } @empty { <kb-etat-vide icone="communication" titre="Aucun message" texte="Écrivez le premier message à la famille." /> }
      </div>
      @if (f.peutEcrire && f.contact) {
        <div class="composer">
          <textarea class="inp" name="message" placeholder="Écrivez un message simple et court" [ngModel]="texte()" (ngModelChange)="texte.set($event)"></textarea>
          <div class="barre">
            <span class="cluster">
              <select class="inp" aria-label="Modèle de message" [ngModel]="''" (ngModelChange)="appliquer($event)"><option value="">Modèle de message…</option>@for (m of modeles(); track m.id) { <option [value]="m.id">{{ m.titre }}</option> }</select>
              <input class="inp" style="width:170px" name="pj" placeholder="Pièce jointe (nom)" [ngModel]="pj()" (ngModelChange)="pj.set($event)" />
            </span>
            <span class="cluster">
              <button type="button" class="btn sm" title="Démonstration : la réponse viendrait du portail parent" (click)="simuler()">Simuler une réponse</button>
              <button type="button" class="btn p" [disabled]="!texte().trim() || enCours()" (click)="envoyer()">Envoyer</button>
            </span>
          </div>
          <span class="k">Plateforme d'abord ; SMS ou WhatsApp si la famille n'utilise pas l'application.</span>
        </div>
      } @else if (!f.peutEcrire) { <kb-bandeau ton="info">Vous consultez cette conversation sans droit d'écriture.</kb-bandeau> }
    }
  `,
})
export class FilMessages {
  private readonly api = inject(CommunicationApi);
  private readonly toasts = inject(Toasts);
  readonly eleveId = input.required<string>();
  /** Notifie le parent après un envoi ou une lecture (rafraîchir la liste des conversations). */
  readonly change = output<void>();

  readonly f = signal<FilMessagesDto | null>(null);
  readonly modeles = signal<ModeleMessageDto[]>([]);
  readonly texte = signal('');
  readonly pj = signal('');
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly canaux = CANAUX;
  readonly date = formaterDate;
  readonly tel = formaterTelephone;

  constructor() {
    this.api.modeles().subscribe((m) => this.modeles.set(m));
    effect(() => {
      const id = this.eleveId();
      untracked(() => {
        this.texte.set('');
        this.pj.set('');
        this.erreur.set(null);
        this.api.fil(id).subscribe({
          next: (x) => {
            this.f.set(x);
            if (x.peutEcrire && x.messages.some((m) => m.sens === 'famille' && !m.lu)) this.api.lire(id).subscribe((y) => { this.f.set(y); this.change.emit(); });
          },
          error: (e) => this.erreur.set(messageErreur(e)),
        });
      });
    });
  }

  appliquer(id: string): void {
    const m = this.modeles().find((x) => x.id === id);
    if (m) this.texte.set(m.contenu.replace('{prenom}', this.f()?.eleveNom.split(' ')[0] ?? ''));
  }

  private recharger(): void {
    this.api.fil(this.eleveId()).subscribe((x) => this.f.set(x));
    this.change.emit();
  }

  envoyer(): void {
    this.erreur.set(null);
    this.enCours.set(true);
    this.api.envoyer(this.eleveId(), this.texte(), this.pj() || undefined).subscribe({
      next: () => {
        this.enCours.set(false);
        this.texte.set('');
        this.pj.set('');
        this.toasts.succes('Message envoyé');
        this.recharger();
      },
      error: (e) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }

  simuler(): void {
    this.api.reponseDemo(this.eleveId(), 'Bien reçu, merci. Je passe à l\'école demain matin.').subscribe({
      next: () => this.api.fil(this.eleveId()).subscribe((x) => { this.f.set(x); this.change.emit(); }),
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }
}
