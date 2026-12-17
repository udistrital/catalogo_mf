import { Component, OnDestroy } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { CatalogoChatComponent } from './components/catalogo-chat/catalogo-chat.component';

@Component({
  selector: 'app-root',
  imports: [CatalogoChatComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  standalone: true
})
export class AppComponent implements OnDestroy {
  title = 'catalogo_chat';
  private readonly onLanguage = (event: Event) => {
    const lang = (event as CustomEvent<string>).detail;
    if (lang === 'es' || lang === 'en') this.translate.use(lang);
  };

  constructor(private readonly translate: TranslateService) {
    try { if (localStorage.getItem('catalogo_locale') === 'en') this.translate.use('en'); } catch { /* Español por defecto. */ }
    window.addEventListener('catalogo-language', this.onLanguage);
  }

  ngOnDestroy(): void {
    window.removeEventListener('catalogo-language', this.onLanguage);
  }
}
