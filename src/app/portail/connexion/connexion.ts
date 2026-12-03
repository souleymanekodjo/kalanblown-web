import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '@core/auth/session';
import { MICROSERVICE } from '@core/ms/registre';
import { CompteDemo } from '@shared/ms/descripteur';
import { Icone } from '@shared/ui/icone';
import { messageErreur } from '@shared/utils/erreurs';

@Component({
  selector: 'kb-connexion',
  imports: [FormsModule, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './connexion.html',
  styleUrl: './connexion.scss',
})
export class Connexion implements OnInit {
  private readonly session = inject(SessionService);
  private readonly ms = inject(MICROSERVICE);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly identifiant = signal('');
  readonly motDePasse = signal('');
  readonly voir = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly comptes = signal<CompteDemo[]>([]);
  readonly message = this.session.message;

  ngOnInit(): void {
    this.ms.comptesDemo().subscribe({ next: (c) => this.comptes.set(c), error: () => void 0 });
  }

  choisir(c: CompteDemo): void {
    this.identifiant.set(c.email);
    this.motDePasse.set('kalanblown');
    this.erreur.set(null);
  }

  valider(): void {
    if (!this.identifiant().trim() || !this.motDePasse()) {
      this.erreur.set('Saisissez votre identifiant et votre mot de passe.');
      return;
    }
    this.enCours.set(true);
    this.erreur.set(null);
    this.session.connexion(this.identifiant(), this.motDePasse()).subscribe({
      next: (s) => {
        this.enCours.set(false);
        const retour = this.route.snapshot.queryParamMap.get('retour');
        void this.router.navigateByUrl(retour && retour !== '/' ? retour : this.ms.accueil(s));
      },
      error: (e) => {
        this.enCours.set(false);
        this.erreur.set(messageErreur(e, 'Connexion impossible. Réessayez.'));
      },
    });
  }
}
