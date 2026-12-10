import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AppwriteException } from 'appwrite';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-login',
  imports: [ButtonModule, CardModule, InputTextModule, MessageModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  readonly errorMessage = signal<string | null>(null);
  readonly loading = signal(false);

  async login(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.authService.login(email.trim(), password);
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/games';
      await this.router.navigateByUrl(returnUrl);
    } catch (error: unknown) {
      this.errorMessage.set(toLoginErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}

function toLoginErrorMessage(error: unknown): string {
  if (!(error instanceof AppwriteException)) {
    return 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.';
  }
  if (error.code === 401) {
    return 'Nieprawidłowy e-mail lub hasło.';
  }
  if (error.code === 429) {
    return 'Za dużo prób logowania. Spróbuj ponownie za kilka minut.';
  }
  return error.message || 'Wystąpił błąd podczas logowania.';
}
