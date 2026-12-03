import { InjectionToken } from '@angular/core';
import { DescripteurMs } from '@shared/ms/descripteur';

/** Micro-service métier actif, fourni par app.config.ts à partir de son descripteur. */
export const MICROSERVICE = new InjectionToken<DescripteurMs>('MICROSERVICE');
