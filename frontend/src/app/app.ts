import {Component, inject, signal} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {ToastModule} from 'primeng/toast';
import {PwaComponent} from './shared/components/pwa/pwa.component';
import {PwaService} from './core/services/pwa/pwa.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    ToastModule,
    PwaComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('HomelabUI');
  protected readonly pwa = inject(PwaService);
}
