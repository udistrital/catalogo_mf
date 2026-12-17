import { NgZone } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { getSingleSpaExtraProviders, singleSpaAngular } from 'single-spa-angular';

import { AppComponent } from './app/app.component';
import { createAppConfig } from './app/app.config';
import { isCatalogoRootConfig } from './app/config/catalogo-runtime.config';

const lifecycles = singleSpaAngular({
  bootstrapFunction: (props) => {
    const runtime: unknown = (props as typeof props & { environment?: unknown }).environment;
    if (!isCatalogoRootConfig(runtime)) {
      throw new Error('Configuración del asistente ausente en el root');
    }
    const config = createAppConfig(runtime);
    return bootstrapApplication(AppComponent, {
      ...config,
      providers: [...(config.providers ?? []), ...getSingleSpaExtraProviders()],
    });
  },
  template: '<app-root></app-root>',
  NgZone,
});

export const bootstrap = lifecycles.bootstrap;
export const mount = lifecycles.mount;
export const unmount = lifecycles.unmount;
