
import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../Common-Service/auth.service';

function matchPasswords(group: AbstractControl): ValidationErrors | null {
  const pass = group.get('password')?.value;
  const confirm = group.get('confirm')?.value;

  return pass && confirm && pass !== confirm
    ? { mismatch: true }
    : null;
}

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register-page.component.html',
  styleUrl: './register-page.component.css'
})
export class RegisterPageComponent {

  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  showPassword = signal(false);
  showConfirm = signal(false);

  loading = signal(false);
  resendLoading = signal(false);

  error = signal('');
  success = signal('');

  otpStep = signal(false);
  challengeId = signal('');
  maskedEmail = signal('');

  otpExpiryText = signal('05:00');
  resendSeconds = signal(0);

  private expiresAtUtc = '';
  private resendAvailableAtUtc = '';

  otpControl = this.fb.nonNullable.control('', [
    Validators.required,
    Validators.pattern(/^[0-9]{6}$/)
  ]);

  form = this.fb.nonNullable.group(
    {
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100)
        ]
      ],

      email: [
        '',
        [
          Validators.required,
          Validators.email,
          Validators.maxLength(256)
        ]
      ],

      mobile: [
        '',
        [
          Validators.maxLength(20),
          Validators.pattern(/^[0-9+\-\s]{7,20}$/)
        ]
      ],

      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(100),
          Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/)
        ]
      ],

      confirm: [
        '',
        [Validators.required]
      ],

      terms: [
        false,
        [Validators.requiredTrue]
      ]
    },
    {
      validators: matchPasswords
    }
  );

  constructor() {
    timer(0, 1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateCountdown());
  }

  get f() {
    return this.form.controls;
  }

  strength(): number {
    const p = this.f.password.value;

    if (!p) return 0;

    let score = 0;

    if (p.length >= 8) score++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
    if (/\d/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) score++;

    return Math.max(1, score);
  }

  strengthLabel(): string {
    return ['', 'Weak', 'Fair', 'Good', 'Strong'][this.strength()];
  }

  // First action: send OTP
  submit(): void {
    if (this.otpStep()) {
      this.completeRegistration();
    } else {
      this.sendOtp();
    }
  }

  sendOtp(): void {
    if (this.loading()) return;

    this.error.set('');
    this.success.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const {
      name,
      email,
      mobile,
      password,
      confirm
    } = this.form.getRawValue();

    this.loading.set(true);

    this.auth.startRegistration({
      name,
      email,
      mobile,
      password,
      confirmPassword: confirm
    }).subscribe({
      next: response => {
        this.loading.set(false);

        this.challengeId.set(response.challengeId);
        this.maskedEmail.set(response.maskedEmail);

        this.expiresAtUtc = response.expiresAtUtc;
        this.resendAvailableAtUtc = response.resendAvailableAtUtc;

        this.otpControl.reset('');
        this.otpStep.set(true);

        // Lock details after OTP is requested.
        this.form.disable();

        this.success.set(
          `A verification code has been sent to ${response.maskedEmail}.`
        );

        this.updateCountdown();
      },

      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.getErrorMessage(err));
      }
    });
  }

  // Second action: verify OTP and create account
  completeRegistration(): void {
    if (this.loading()) return;

    this.error.set('');
    this.success.set('');

    if (this.otpControl.invalid) {
      this.otpControl.markAsTouched();
      return;
    }

    this.loading.set(true);

    this.auth.verifyRegistration(
      this.challengeId(),
      this.otpControl.value
    ).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl(this.safeReturnUrl());
      },

      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.getErrorMessage(err));
      }
    });
  }

  // Resend OTP after backend cooldown
  resendOtp(): void {
    if (
      this.resendLoading() ||
      !this.challengeId() ||
      this.resendSeconds() > 0
    ) {
      return;
    }

    this.error.set('');
    this.success.set('');
    this.resendLoading.set(true);

    this.auth.resendRegistrationOtp(this.challengeId()).subscribe({
      next: response => {
        this.resendLoading.set(false);

        this.challengeId.set(response.challengeId);
        this.maskedEmail.set(response.maskedEmail);

        this.expiresAtUtc = response.expiresAtUtc;
        this.resendAvailableAtUtc = response.resendAvailableAtUtc;

        this.otpControl.reset('');

        this.success.set('A new verification code has been sent.');
        this.updateCountdown();
      },

      error: (err: HttpErrorResponse) => {
        this.resendLoading.set(false);
        this.error.set(this.getErrorMessage(err));
      }
    });
  }

  // Return to details if the user entered the wrong email.
  editDetails(): void {
    this.form.enable();

    this.otpStep.set(false);
    this.challengeId.set('');
    this.maskedEmail.set('');

    this.otpControl.reset('');
    this.error.set('');
    this.success.set('');

    this.expiresAtUtc = '';
    this.resendAvailableAtUtc = '';

    this.otpExpiryText.set('05:00');
    this.resendSeconds.set(0);
  }

  private updateCountdown(): void {
    if (!this.otpStep()) return;

    const now = Date.now();

    if (this.expiresAtUtc) {
      const expirySeconds = Math.max(
        0,
        Math.ceil((Date.parse(this.expiresAtUtc) - now) / 1000)
      );

      this.otpExpiryText.set(this.formatTime(expirySeconds));

      if (expirySeconds === 0) {
        this.error.set('Your OTP has expired. Please request a new OTP.');
      }
    }

    if (this.resendAvailableAtUtc) {
      const seconds = Math.max(
        0,
        Math.ceil((Date.parse(this.resendAvailableAtUtc) - now) / 1000)
      );

      this.resendSeconds.set(seconds);
    }
  }

  private formatTime(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  private getErrorMessage(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return 'We could not reach the server. Please check your connection.';
    }

    return err.error?.message ??
      err.message ??
      'Something went wrong. Please try again.';
  }

  private safeReturnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');

    return url && url.startsWith('/') && !url.startsWith('//')
      ? url
      : '/';
  }
}
