
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AUTH_CONFIG } from './auth.config';
import { Observable, map } from 'rxjs';

export interface InvoiceItem {
  productId: number;
  productName: string;
  productImage?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface InvoiceCustomer {
  customerName: string;
  email: string;
  mobileNumber: string;
  deliveryAddress: string;
}

export interface InvoicePaymentDetails {
  paymentMethod: string;
  paymentStatus: string;
}

export interface InvoiceDetails {
  invoiceNumber: string;
  invoiceDate: string;
  orderId: number;
  orderNumber: string;
  orderStatus: string;

  customerDetails: InvoiceCustomer;
  paymentDetails: InvoicePaymentDetails;

  items: InvoiceItem[];
  subTotal: number;
  totalAmount: number;
}

@Injectable({
  providedIn: 'root'
})
export class InvoiceService {
  private http = inject(HttpClient);

  private readonly baseUrl = `${AUTH_CONFIG.apiRoot}/Invoice`;

  getInvoice(orderId: number): Observable<InvoiceDetails> {
    return this.http
      .get<any>(`${this.baseUrl}/${orderId}`)
      .pipe(
        map(response => response?.data ?? response)
      );
  }

  downloadInvoice(orderId: number): Observable<Blob> {
    return this.http.get(
      `${this.baseUrl}/download/${orderId}`,
      { responseType: 'blob' }
    );
  }

  saveInvoicePdf(orderId: number, orderNumber: string): void {
    this.downloadInvoice(orderId).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');

        anchor.href = url;
        anchor.download = `LuxeKart-Invoice-${orderNumber}.pdf`;

        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);

        window.setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);
      },
      error: error => {
        console.error('Invoice download failed:', error);
      }
    });
  }
}
