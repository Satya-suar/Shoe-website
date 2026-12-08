
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AUTH_CONFIG } from './auth.config';

export interface DemoCheckoutItem {
  productId: number;
  quantity: number;
}

export interface DemoCreateRequest {
  addressId: number;
  items: DemoCheckoutItem[];
}

export interface DemoCreateResponse {
  success: boolean;
  message: string;
  data: {
    orderId: number;
    orderNumber: string;
    totalAmount: number;
    paymentMethod: string;
    orderStatus: string;
    transactionReference: string;
    paymentStatus: string;
    qrPayload: string;
    isDemo: boolean;
  };
}

export interface DemoScanRequest {
  qrPayload: string;
}

export interface DemoConfirmRequest {
  qrPayload: string;
  result: 'SUCCESS' | 'FAILED';
}

@Injectable({
  providedIn: 'root'
})
export class DemoPaymentApiService {

  private http = inject(HttpClient);

  private readonly baseUrl =
    `${AUTH_CONFIG.apiRoot}/DemoPayment`;

  // Create a demo order and get its QR payload.
  createDemoPayment(
    request: DemoCreateRequest
  ): Observable<DemoCreateResponse> {
    return this.http.post<DemoCreateResponse>(
      `${this.baseUrl}/create`,
      request
    );
  }

  // Validate QR content scanned inside LuxeKart.
  scanDemoQr(
    request: DemoScanRequest
  ): Observable<any> {
    return this.http.post<any>(
      `${this.baseUrl}/scan`,
      request
    );
  }

  // Simulate demo payment success or failure.
  confirmDemoPayment(
    request: DemoConfirmRequest
  ): Observable<any> {
    return this.http.post<any>(
      `${this.baseUrl}/confirm`,
      request
    );
  }

  // Retrieve the current demo payment status.
  getDemoPaymentStatus(
    reference: string
  ): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/status/${encodeURIComponent(reference)}`
    );
  }
}
