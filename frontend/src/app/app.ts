import {Component, signal} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {UserMenuComponent} from './shared/components/user-menu/user-menu.component';
import {ToastModule} from 'primeng/toast';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    UserMenuComponent,
    ToastModule
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('HomelabUI');
}
