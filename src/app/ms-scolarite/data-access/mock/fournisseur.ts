import { EnvironmentProviders, makeEnvironmentProviders, inject, provideAppInitializer } from '@angular/core';
import { MockDb } from './mock-db';

export { mockIntercepteur } from './mock-intercepteur';
export { MockDb } from './mock-db';

/** Charge la base simulée avant le démarrage de l'application. À n'utiliser que dans app.config.ts (règle 7). */
export function provideMockBackend(): EnvironmentProviders {
  return makeEnvironmentProviders([provideAppInitializer(() => inject(MockDb).initialiser())]);
}
