
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import {
  Observable,
  map,
  of,
  switchMap,
  tap,
  throwError,
  timer
} from 'rxjs';

import { AUTH_CONFIG } from './auth.config';

export interface AuthUser {
  id: number | string;
  name: string;
  email: string;
  mobile?: string;
  image?: string;
  role: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  remember: boolean;
}

export interface RegisterRequest {
  name: string;
  email: string;
  mobile?: string;
  password: string;
  confirmPassword: string;
}
export interface RegistrationOtpResponse {
  challengeId: string;
  maskedEmail: string;
  expiresAtUtc: string;
  resendAvailableAtUtc: string;
}

export interface LoginOtpResponse {
  challengeId: string;
  maskedEmail: string;
  expiresAtUtc: string;
  resendAvailableAtUtc: string;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

interface BackendAuthResponse {
  token: string;
  expiresAt: string;
  customer: {
    customerId: number;
    fullName: string;
    email: string;
    mobileNumber?: string | null;
    role?: string | null;
  };
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface Session {
  token: string;
  user: AuthUser;
}

interface MockUser extends AuthUser {
  password: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  private http = inject(HttpClient);
  private router = inject(Router);

  private session = signal<Session | null>(this.read());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);

  // =====================================
  // READ ROLE FROM JWT
  // =====================================

  private getRoleFromToken(token: string): string {

    try {

      const payload = token.split('.')[1];

      if (!payload) return 'Customer';

      const base64 = payload
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const decoded = JSON.parse(
        atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
      );

      return (
        decoded.role ??
        decoded.Role ??
        decoded['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ??
        'Customer'
      );

    } catch {

      return 'Customer';
    }
  }

  // =====================================
  // ROLE CHECK
  // =====================================

  isAdmin(): boolean {

    return this.session()?.user.role?.toLowerCase() === 'admin';
  }

  // =====================================
  // MAP BACKEND RESPONSE
  // =====================================

  private mapAuthResponse(
    response: ApiResponse<BackendAuthResponse>
  ): AuthResponse {

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Authentication failed.');
    }

    const customer = response.data.customer;
    const token = response.data.token;

    return {
      token,
      user: {
        id: customer.customerId,
        name: customer.fullName,
        email: customer.email,
        mobile: customer.mobileNumber ?? undefined,
        role: customer.role || this.getRoleFromToken(token)
      }
    };
  }

 // =====================================
// LOGIN OTP - STEP 1
// POST: api/Auth/login/start
// =====================================

startLogin(req: LoginRequest): Observable<LoginOtpResponse> {

  return this.http.post<ApiResponse<LoginOtpResponse>>(
    `${AUTH_CONFIG.apiRoot}/Auth/login/start`,
    {
      email: req.email.trim(),
      password: req.password
    }
  ).pipe(
    map(response => {
      if (!response.success || !response.data) {
        throw new Error(response.message || 'Unable to start login.');
      }

      return response.data;
    })
  );
}


// =====================================
// LOGIN OTP - STEP 2
// POST: api/Auth/login/verify
// =====================================

verifyLogin(
  challengeId: string,
  otp: string,
  remember: boolean
): Observable<AuthUser> {

  return this.http.post<ApiResponse<BackendAuthResponse>>(
    `${AUTH_CONFIG.apiRoot}/Auth/login/verify`,
    {
      challengeId,
      otp: otp.trim()
    }
  ).pipe(
    map(response => this.mapAuthResponse(response)),

    tap(res => {
      this.save(
        {
          token: res.token,
          user: res.user
        },
        remember
      );
    }),

    map(res => res.user)
  );
}


// =====================================
// RESEND LOGIN OTP
// POST: api/Auth/resend-otp
// =====================================

resendLoginOtp(
  challengeId: string
): Observable<LoginOtpResponse> {

  return this.http.post<ApiResponse<LoginOtpResponse>>(
    `${AUTH_CONFIG.apiRoot}/Auth/resend-otp`,
    {
      challengeId
    }
  ).pipe(
    map(response => {
      if (!response.success || !response.data) {
        throw new Error(response.message || 'Unable to resend OTP.');
      }

      return response.data;
    })
  );
}
  
  // =====================================
  // REGISTRATION OTP - STEP 1
  // POST: api/Auth/register/start
  // =====================================

  startRegistration(
    req: RegisterRequest
  ): Observable<RegistrationOtpResponse> {

    return this.http.post<ApiResponse<RegistrationOtpResponse>>(
      `${AUTH_CONFIG.apiRoot}/Auth/register/start`,
      {
        fullName: req.name.trim(),
        email: req.email.trim(),
        mobileNumber: req.mobile?.trim() || null,
        password: req.password,
        confirmPassword: req.confirmPassword
      }
    ).pipe(
      map(response => {
        if (!response.success || !response.data) {
          throw new Error(
            response.message || 'Unable to send verification OTP.'
          );
        }

        return response.data;
      })
    );
  }


  // =====================================
  // REGISTRATION OTP - STEP 2
  // POST: api/Auth/register/verify
  // =====================================

  verifyRegistration(
    challengeId: string,
    otp: string
  ): Observable<AuthUser> {

    return this.http.post<ApiResponse<BackendAuthResponse>>(
      `${AUTH_CONFIG.apiRoot}/Auth/register/verify`,
      {
        challengeId: challengeId,
        otp: otp.trim()
      }
    ).pipe(
      map(response => this.mapAuthResponse(response)),

      tap(res => {
        this.save(
          {
            token: res.token,
            user: res.user
          },
          true
        );
      }),

      map(res => res.user)
    );
  }


  // =====================================
  // RESEND REGISTRATION OTP
  // POST: api/Auth/resend-otp
  // =====================================

  resendRegistrationOtp(
    challengeId: string
  ): Observable<RegistrationOtpResponse> {

    return this.http.post<ApiResponse<RegistrationOtpResponse>>(
      `${AUTH_CONFIG.apiRoot}/Auth/resend-otp`,
      {
        challengeId: challengeId
      }
    ).pipe(
      map(response => {
        if (!response.success || !response.data) {
          throw new Error(
            response.message || 'Unable to resend OTP.'
          );
        }

        return response.data;
      })
    );
  }


  // =====================================
  // GET LOGGED-IN CUSTOMER
  // GET: api/Auth/my-account
  // =====================================

  getMyAccount(): Observable<AuthUser> {

    return this.http.get<ApiResponse<{
      customerId: number;
      fullName: string;
      email: string;
      mobileNumber?: string | null;
      role?: string | null;
    }>>(
      AUTH_CONFIG.apiRoot + AUTH_CONFIG.endpoints.myAccount
    ).pipe(
      map(response => {

        if (!response.success || !response.data) {
          throw new Error(response.message || 'Unable to retrieve account.');
        }

        const currentSession = this.session();

        const user: AuthUser = {
          id: response.data.customerId,
          name: response.data.fullName,
          email: response.data.email,
          mobile: response.data.mobileNumber ?? undefined,
          role: response.data.role ||
            this.getRoleFromToken(currentSession?.token ?? '')
        };

        if (currentSession) {
          this.save(
            {
              token: currentSession.token,
              user
            },
            this.isRemembered()
          );
        }

        return user;
      })
    );
  }

  // =====================================
  // LOGOUT
  // =====================================

  logout(redirect = false): void {

    this.clear();

    if (redirect) {
      this.router.navigate(['/login']);
    }
  }

  // =====================================
  // SESSION EXPIRED
  // =====================================

  sessionExpired(): void {

    const returnUrl = this.router.url;

    this.clear();

    this.router.navigate(['/login'], {
      queryParams: {
        expired: 1,
        returnUrl
      }
    });
  }

  // =====================================
  // MOCK LOGIN
  // =====================================

  private mockLogin(req: LoginRequest): Observable<AuthResponse> {

    const d = AUTH_CONFIG.demo;
    const email = req.email.trim().toLowerCase();

    return timer(700).pipe(
      switchMap(() => {

        if (email === d.email && req.password === d.password) {

          return of<AuthResponse>({
            token: 'mock-token-' + Date.now(),
            user: {
              id: 1,
              name: d.name,
              email: d.email,
              role: 'Customer'
            }
          });
        }

        const found = this.mockUsers().find(
          u => u.email === email && u.password === req.password
        );

        if (found) {

          const { password, ...user } = found;

          return of<AuthResponse>({
            token: 'mock-token-' + Date.now(),
            user: {
              ...user,
              role: user.role || 'Customer'
            }
          });
        }

        return throwError(
          () => new HttpErrorResponse({
            status: 401,
            error: {
              message: 'Incorrect email or password.'
            }
          })
        );
      })
    );
  }

  // =====================================
  // MOCK REGISTER
  // =====================================

  private mockRegister(req: RegisterRequest): Observable<AuthResponse> {

    const email = req.email.trim().toLowerCase();

    return timer(900).pipe(
      switchMap(() => {

        const users = this.mockUsers();

        if (
          email === AUTH_CONFIG.demo.email ||
          users.some(u => u.email === email)
        ) {
          return throwError(
            () => new HttpErrorResponse({
              status: 409,
              error: {
                message: 'An account with this email already exists.'
              }
            })
          );
        }

        const user: MockUser = {
          id: Date.now(),
          name: req.name.trim(),
          email,
          mobile: req.mobile?.trim() || undefined,
          password: req.password,
          role: 'Customer'
        };

        try {
          localStorage.setItem(
            AUTH_CONFIG.mockUsersKey,
            JSON.stringify([...users, user])
          );
        } catch {}

        const { password, ...safe } = user;

        return of<AuthResponse>({
          token: 'mock-token-' + Date.now(),
          user: safe
        });
      })
    );
  }

  // =====================================
  // MOCK USERS
  // =====================================

  private mockUsers(): MockUser[] {

    try {

      const raw = localStorage.getItem(AUTH_CONFIG.mockUsersKey);
      const list = raw ? JSON.parse(raw) : [];

      return Array.isArray(list)
        ? list.map((u: any) => ({
            ...u,
            role: u.role || 'Customer'
          }))
        : [];

    } catch {

      return [];
    }
  }

  // =====================================
  // STORAGE
  // =====================================

  private save(s: Session, remember: boolean): void {

    this.session.set(s);

    try {

      localStorage.removeItem(AUTH_CONFIG.storageKey);
      sessionStorage.removeItem(AUTH_CONFIG.storageKey);

      (remember ? localStorage : sessionStorage).setItem(
        AUTH_CONFIG.storageKey,
        JSON.stringify(s)
      );

    } catch {}
  }

  private clear(): void {

    this.session.set(null);

    try {
      localStorage.removeItem(AUTH_CONFIG.storageKey);
      sessionStorage.removeItem(AUTH_CONFIG.storageKey);
    } catch {}
  }

  private read(): Session | null {

    try {

      const raw =
        localStorage.getItem(AUTH_CONFIG.storageKey) ??
        sessionStorage.getItem(AUTH_CONFIG.storageKey);

      const s = raw ? JSON.parse(raw) as Session : null;

      if (!s?.token || !s?.user) return null;

      // Backward compatibility with old sessions.
      // Do not trust a missing role as Admin.
      return {
        ...s,
        user: {
          ...s.user,
          role: s.user.role || this.getRoleFromToken(s.token)
        }
      };

    } catch {

      return null;
    }
  }

  private isRemembered(): boolean {

    try {
      return localStorage.getItem(AUTH_CONFIG.storageKey) !== null;
    } catch {
      return false;
    }
  }
}
