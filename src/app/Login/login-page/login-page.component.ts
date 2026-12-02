
import {
  Component,
  OnDestroy,
  inject,
  signal
} from '@angular/core';

import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import {
  ActivatedRoute,
  Router,
  RouterLink
} from '@angular/router';

import { HttpErrorResponse } from '@angular/common/http';

import {
  interval,
  Subscription
} from 'rxjs';

import { AuthService } from '../../Common-Service/auth.service';
import { AUTH_CONFIG } from '../../Common-Service/auth.config';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink
  ],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.css'
})
export class LoginPageComponent implements OnDestroy {

  // =====================================
  // DEPENDENCIES
  // =====================================

  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  // =====================================
  // CONFIGURATION
  // =====================================

  readonly useMock = AUTH_CONFIG.useMock;
  readonly demo = AUTH_CONFIG.demo;

  readonly expired =
    this.route.snapshot.queryParamMap.get('expired') === '1';

  // =====================================
  // LOGIN STATE
  // =====================================

  showPassword = signal(false);
  loading = signal(false);
  error = signal('');

  // =====================================
  // OTP STATE
  // =====================================

  otpStep = signal(false);
  otp = signal('');
  challengeId = signal('');
  maskedEmail = signal('');

  resendSeconds = signal(0);

  private countdownSub?: Subscription;

  // =====================================
  // LOGIN FORM
  // =====================================

  form = this.fb.nonNullable.group({
    email: ['', [
      Validators.required,
      Validators.email
    ]],

    password: ['', [
      Validators.required,
      Validators.minLength(6)
    ]],

    remember: [true]
  });

  get f() {
    return this.form.controls;
  }

  // =====================================
  // DEMO LOGIN
  // =====================================

  fillDemo(): void {

    this.form.patchValue({
      email: this.demo.email,
      password: this.demo.password
    });

  }

  // =====================================
  // STEP 1: START LOGIN
  // EMAIL + PASSWORD
  // =====================================

  submit(): void {

    if (this.loading()) {
      return;
    }

    // If OTP screen is active, verify OTP.
    if (this.otpStep()) {
      this.verifyOtp();
      return;
    }

    // Validate login form.
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set('');

    const loginData = this.form.getRawValue();

    this.auth.startLogin(loginData).subscribe({

      next: response => {

        this.loading.set(false);

        // Store OTP challenge information.
        this.challengeId.set(response.challengeId);
        this.maskedEmail.set(response.maskedEmail);

        // Clear previous OTP.
        this.otp.set('');

        // Move to OTP screen.
        this.otpStep.set(true);

        // Start resend countdown.
        this.startResendCountdown(
          response.resendAvailableAtUtc
        );

      },

      error: (err: HttpErrorResponse) => {

        this.loading.set(false);

        this.error.set(
          err.status === 0
            ? 'We could not reach the server. Please check your connection.'
            : err.error?.message ??
              'Unable to sign in. Please check your details and try again.'
        );

      }

    });

  }

  // =====================================
  // STEP 2: VERIFY OTP
  // =====================================

  verifyOtp(): void {

    if (this.loading()) {
      return;
    }

    const enteredOtp = this.otp().trim();

    // Validate six-digit OTP.
    if (!/^[0-9]{6}$/.test(enteredOtp)) {

      this.error.set(
        'Please enter a valid 6-digit OTP.'
      );

      return;
    }

    if (!this.challengeId()) {

      this.error.set(
        'Your login verification session is invalid. Please sign in again.'
      );

      this.backToLogin();
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.auth.verifyLogin(
      this.challengeId(),
      enteredOtp,
      this.form.controls.remember.value
    ).subscribe({

      next: user => {

        this.loading.set(false);

        this.stopCountdown();

        // Check return URL.
        const returnUrl = this.safeReturnUrl();

        if (returnUrl !== '/') {

          this.router.navigateByUrl(returnUrl);
          return;

        }

        // Redirect based on user role.
        if (user.role?.toLowerCase() === 'admin') {

          this.router.navigate(['/admin']);

        } else {

          this.router.navigate(['/']);

        }

      },

      error: (err: HttpErrorResponse) => {

        this.loading.set(false);

        this.error.set(
          err.status === 0
            ? 'We could not reach the server. Please check your connection.'
            : err.error?.message ??
              'OTP verification failed. Please try again.'
        );

      }

    });

  }

  // =====================================
  // OTP INPUT FILTER
  // =====================================

  onOtpInput(event: Event): void {

    const input = event.target as HTMLInputElement;

    const digitsOnly = input.value
      .replace(/[^0-9]/g, '')
      .slice(0, 6);

    this.otp.set(digitsOnly);

    input.value = digitsOnly;

  }

  // =====================================
  // RESEND OTP
  // =====================================

  resendOtp(): void {

    if (
      this.loading() ||
      this.resendSeconds() > 0
    ) {
      return;
    }

    if (!this.challengeId()) {

      this.error.set(
        'Your verification session has expired. Please sign in again.'
      );

      this.backToLogin();
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.auth.resendLoginOtp(
      this.challengeId()
    ).subscribe({

      next: response => {

        this.loading.set(false);

        this.challengeId.set(response.challengeId);
        this.maskedEmail.set(response.maskedEmail);

        this.otp.set('');

        this.startResendCountdown(
          response.resendAvailableAtUtc
        );

      },

      error: (err: HttpErrorResponse) => {

        this.loading.set(false);

        this.error.set(
          err.status === 0
            ? 'We could not reach the server. Please check your connection.'
            : err.error?.message ??
              'Unable to resend OTP. Please try again.'
        );

      }

    });

  }

  // =====================================
  // RESEND OTP COUNTDOWN
  // =====================================

  private startResendCountdown(
    resendAt: string
  ): void {

    this.stopCountdown();

    const updateCountdown = (): void => {

      const remaining = Math.max(
        0,
        Math.ceil(
          (
            new Date(resendAt).getTime() -
            Date.now()
          ) / 1000
        )
      );

      this.resendSeconds.set(remaining);

      if (remaining <= 0) {
        this.stopCountdown();
      }

    };

    updateCountdown();

    if (this.resendSeconds() > 0) {

      this.countdownSub = interval(1000).subscribe(() => {

        updateCountdown();

      });

    }

  }

  // =====================================
  // STOP COUNTDOWN
  // =====================================

  private stopCountdown(): void {

    this.countdownSub?.unsubscribe();

    this.countdownSub = undefined;

  }

  // =====================================
  // BACK TO LOGIN
  // =====================================

  backToLogin(): void {

    this.stopCountdown();

    this.otpStep.set(false);

    this.otp.set('');
    this.challengeId.set('');
    this.maskedEmail.set('');

    this.resendSeconds.set(0);

    this.error.set('');

  }

  // =====================================
  // SAFE RETURN URL
  // =====================================

  private safeReturnUrl(): string {

    const url =
      this.route.snapshot.queryParamMap.get('returnUrl');

    return (
      url &&
      url.startsWith('/') &&
      !url.startsWith('//')
    )
      ? url
      : '/';

  }

  // =====================================
  // COMPONENT DESTROY
  // =====================================

  ngOnDestroy(): void {

    this.stopCountdown();

  }

}
