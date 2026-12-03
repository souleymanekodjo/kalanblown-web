import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommunicationApi } from '../../data-access/api/communication-api';
import { ModeleMessageDto } from '../../util-modeles/dto';

/** Modèles de message proposés dans les conversations ; {prenom} est remplacé par le prénom de l'élève. */
@Component({
  selector: 'kb-communication-modeles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.mod { padding: 12px 0; border-bottom: 1px solid var(--kb-separateur); } .mod:last-child { border-bottom: 0; } .mod p { margin: 4px 0 0; color: var(--kb-texte-2); }`,
  template: `
    <section class="card">
      <h2 class="h">Modèles de message</h2>
      <p class="k">Ils s'utilisent depuis la zone d'écriture d'une conversation ; le texte reste modifiable avant l'envoi.</p>
      @for (m of liste(); track m.id) { <div class="mod"><strong>{{ m.titre }}</strong><p>{{ m.contenu }}</p></div> }
    </section>
  `,
})
export class CommunicationModeles {
  readonly liste = signal<ModeleMessageDto[]>([]);
  constructor() {
    inject(CommunicationApi).modeles().subscribe((l) => this.liste.set(l));
  }
}
