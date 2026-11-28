import {Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {HttpClient} from '@angular/common/http';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {AuthService} from '../../../core/services/auth/auth.service';
import {environment} from '../../../../environments/environment';

/**
 * Where GitHub and Google send the browser back. The address holds a one-time code, which is exchanged for a session
 * with a POST; accounts with two-step login are asked for their code here.
 */
@Component({
  selector: 'app-oauth2-redirect',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, InputTextModule],
  templateUrl: './oauth2-redirect.component.html',
  styleUrl: './oauth2-redirect.component.scss',
})
export class Oauth2RedirectComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private code: string | null = null;
  needsMfa = signal(false);
  busy = signal(false);
  error = signal<string | null>(null);
  mfaCode = '';

  ngOnInit(): void {
    this.code = this.route.snapshot.queryParamMap.get('code');
    // The code must not stay in the address bar or the history.
    history.replaceState(null, '', '/oauth2-redirect');
    if (!this.code) {
      this.router.navigate(['/login'], {queryParams: {error: 'oauth_failed'}});
      return;
    }
    this.exchange();
  }

  exchange() {
    this.busy.set(true);
    this.error.set(null);
    const body = {code: this.code, mfaCode: this.needsMfa() ? this.mfaCode.trim() : null};
    this.http.post<{token?: string; mfaRequired?: boolean}>(`${environment.apiUrl}/auth/oauth2/exchange`, body, {withCredentials: true}).subscribe({
      next: response => {
        this.busy.set(false);
        if (response.mfaRequired) {
          this.needsMfa.set(true);
          return;
        }
        this.authService.setSession(response.token!);
        this.authService.fetchCurrentUser().subscribe({
          next: user => this.router.navigate([user?.twoStepSetupRequired ? '/security' : '/dashboard']),
          error: () => this.router.navigate(['/login'], {queryParams: {error: 'oauth_failed'}}),
        });
      },
      error: response => {
        this.busy.set(false);
        if (this.needsMfa() && response.status === 401 && !/expired/i.test(response.error?.message ?? '')) {
          this.error.set('AUTH.LOGIN.ERRORS.INVALID_CREDENTIALS');
          return;
        }
        this.router.navigate(['/login'], {queryParams: {error: 'oauth_failed'}});
      },
    });
  }
}
