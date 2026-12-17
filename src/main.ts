import { bootstrapApplication } from '@angular/platform-browser';

import { AppComponent } from './app/app.component';
import { createAppConfig } from './app/app.config';
import { environment } from './environments/environment';

bootstrapApplication(AppComponent, createAppConfig(environment))
  .catch((error) => console.error(error));
