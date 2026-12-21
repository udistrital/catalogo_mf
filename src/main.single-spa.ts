import { NgZone } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { getSingleSpaExtraProviders, singleSpaAngular } from 'single-spa-angular';

import { AppComponent } from './app/app.component';
import { createAppConfig } from './app/app.config';
import { isCatalogoRootConfig } from './app/config/catalogo-runtime.config';
import { environment } from './environments/environment';

const lifecycles = singleSpaAngular({
  bootstrapFunction: (props) => {
    const runtime: unknown = (props as typeof props & { environment?: unknown }).environment;
    if (!isCatalogoRootConfig(runtime)) {
      throw new Error('Configuración del asistente ausente en el root');
    }
    // OAuth comes exclusively from the root; the MF owns the chat API base URL.
    const config = createAppConfig({
      ...runtime,
      assetBaseUrl: environment.microcliente_url || runtime.assetBaseUrl,
      api_gestor_vectorial_conocimiento: environment.api_gestor_vectorial_conocimiento,
    });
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
