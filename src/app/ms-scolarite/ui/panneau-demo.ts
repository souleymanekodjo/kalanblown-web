import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icone } from '@shared/ui/icone';
import { Toasts } from '@shared/ui/toasts';
import { ajouterJours, formaterDateHeure, formaterTelephone } from '@shared/utils/format';
import { telechargerJson } from '@shared/export/export';
import { DemoApi } from '../data-access/api/demo-api';
import { EnvoiSimule } from '../util-modeles/modeles';

const ICONE_CANAL = { sms: 'telephone', whatsapp: 'communication', app: 'cloche' } as const;
const LIBELLE_CANAL = { sms: 'SMS', whatsapp: 'WhatsApp', app: 'Application' } as const;

/** Panneau de démonstration : horloge simulée, messages « envoyés » aux familles, sauvegarde des données. */
@Component({
  selector: 'kb-panneau-demo',
  imports: [FormsModule, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--kb-texte-3); margin: 18px 0 8px; }
    .ligne { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .envoi { border: 1px solid var(--kb-bord); border-radius: var(--kb-rayon); padding: 8px 10px; margin-bottom: 8px; font-size: 13px; background: var(--kb-surface); }
    .envoi .t { display: flex; justify-content: space-between; gap: 8px; color: var(--kb-texte-3); font-size: 12px; }
    .envoi p { margin: 4px 0 0; color: var(--kb-texte); }
    .note { font-size: 12.5px; color: var(--kb-texte-3); margin: 6px 0 0; }
  `,
  template: `
    <h3>Horloge simulée</h3>
    <div class="ligne">
      <input class="inp" type="datetime-local" [ngModel]="horloge()" (ngModelChange)="horloge.set($event)" aria-label="Date et heure simulées" />
      <button type="button" class="btn p" (click)="appliquerHorloge()">Appliquer</button>
    </div>
    <div class="ligne" style="margin-top:8px">
      <button type="button" class="btn" (click)="decaler(1)">+ 1 jour</button>
      <button type="button" class="btn" (click)="fixer('08:40')">Aujourd'hui 08:40</button>
      <button type="button" class="btn" (click)="fixer('17:30')">17:30</button>
    </div>
    <p class="note">Les tâches « À traiter », les retards de paiement et les expirations se recalculent à partir de cette heure.</p>

    <h3>Données</h3>
    <div class="ligne">
      <button type="button" class="btn" (click)="exporter()"><kb-icone nom="telecharger" [taille]="16" /> Exporter</button>
      <label class="btn"><kb-icone nom="televerser" [taille]="16" /> Importer<input type="file" accept="application/json" hidden (change)="importer($event)" /></label>
      <button type="button" class="btn" (click)="reinitialiser()"><kb-icone nom="rafraichir" [taille]="16" /> Réinitialiser</button>
    </div>
    <p class="note">Tout est enregistré dans ce navigateur (IndexedDB). Aucun serveur n'est utilisé.</p>

    <h3>Messages envoyés ({{ envois().length }})</h3>
    @for (e of envois(); track e.id) {
      <div class="envoi">
        <div class="t">
          <span><kb-icone [nom]="icone(e)" [taille]="14" /> {{ canal(e) }} · {{ e.destinataire }} · {{ tel(e.telephone) }}</span>
          <span>{{ date(e.dateHeure) }}</span>
        </div>
        <p>{{ e.contenu }}</p>
      </div>
    } @empty {
      <p class="note">Aucun message envoyé pour l'instant. Enregistrez une absence, un paiement ou un incident pour voir les messages partir.</p>
    }
  `,
})
export class PanneauDemo implements OnInit {
  private readonly api = inject(DemoApi);
  private readonly toasts = inject(Toasts);
  readonly envois = signal<EnvoiSimule[]>([]);
  readonly horloge = signal('');

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.api.envois().subscribe((e) => this.envois.set(e.slice(0, 40)));
    this.api.horloge().subscribe((h) => this.horloge.set(h.maintenant));
  }

  icone = (e: EnvoiSimule) => ICONE_CANAL[e.canal];
  canal = (e: EnvoiSimule) => LIBELLE_CANAL[e.canal];
  tel = (t: string) => formaterTelephone(t);
  date = (d: string) => formaterDateHeure(d);

  appliquerHorloge(): void {
    this.api.fixerHorloge(this.horloge()).subscribe({
      next: () => this.recharger('Horloge mise à jour'),
      error: () => this.toasts.erreur('Date invalide'),
    });
  }
  decaler(jours: number): void {
    const v = this.horloge();
    this.horloge.set(`${ajouterJours(v.slice(0, 10), jours)}T${v.slice(11, 16)}`);
    this.appliquerHorloge();
  }
  fixer(heure: string): void {
    this.horloge.set(`${this.horloge().slice(0, 10)}T${heure}`);
    this.appliquerHorloge();
  }
  exporter(): void {
    this.api.exporter().subscribe((db) => telechargerJson('kalanblown-donnees.json', db));
  }
  importer(ev: Event): void {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) return;
    void f.text().then((t) => {
      try {
        this.api.importer(JSON.parse(t)).subscribe({ next: () => this.recharger('Données importées'), error: () => this.toasts.erreur('Fichier invalide') });
      } catch {
        this.toasts.erreur('Fichier invalide');
      }
    });
  }
  reinitialiser(): void {
    this.api.reinitialiser().subscribe(() => this.recharger('Données de démonstration rétablies'));
  }
  private recharger(message: string): void {
    this.toasts.succes(message);
    setTimeout(() => location.reload(), 600);
  }
}
