import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { MICROSERVICE } from '@core/ms/registre';
import { erreurIntercepteur, jetonIntercepteur } from '@core/http/intercepteurs';
import { fournirDescripteurScolarite } from '@scolarite/descripteur';
import { mockIntercepteur, provideMockBackend } from '@scolarite/data-access/mock/fournisseur';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    // Le faux serveur est le dernier intercepteur : pour brancher un vrai backend, retirer les 2 lignes « mock ».
    provideHttpClient(withInterceptors([jetonIntercepteur, erreurIntercepteur, mockIntercepteur])),
    provideMockBackend(),
    { provide: MICROSERVICE, useFactory: fournirDescripteurScolarite },
  ],
};
