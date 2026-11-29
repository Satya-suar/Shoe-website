
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  InvoiceService,
  InvoiceDetails
} from '../../Common-Service/invoice.service';

import { MyServiceService } from '../../Common-Service/my-service.service';

@Component({
  selector: 'app-invoice',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './invoice.component.html',
  styleUrl: './invoice.component.css'
})
export class InvoiceComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private invoiceService = inject(InvoiceService);
  private myService = inject(MyServiceService);

  invoice = signal<InvoiceDetails | null>(null);
  isLoading = signal(true);
  loadFailed = signal(false);
  downloadBusy = signal(false);

  imageUrl = this.myService.imageUrl;
  currentOrderId = 0;

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const id = Number(
        params.get('orderId') ?? params.get('no') ?? ''
      );

      if (!id || !Number.isFinite(id)) {
        this.invoice.set(null);
        this.isLoading.set(false);
        this.loadFailed.set(true);
        return;
      }

      this.currentOrderId = id;
      this.loadInvoice(id);
    });
  }

  loadInvoice(orderId: number): void {
    this.isLoading.set(true);
    this.loadFailed.set(false);
    this.invoice.set(null);

    this.invoiceService.getInvoice(orderId).subscribe({
      next: response => {
        this.invoice.set(response ?? null);
        this.isLoading.set(false);

        if (!response) {
          this.loadFailed.set(true);
        }
      },
      error: error => {
        console.error('Unable to load invoice:', error);
        this.loadFailed.set(true);
        this.isLoading.set(false);
      }
    });
  }

  getImage(image: string | null | undefined): string {
    if (!image) {
      return '';
    }

    if (/^https?:\/\//i.test(image)) {
      return image;
    }

    return `${this.imageUrl.replace(/\/$/, '')}/${image.replace(/^\//, '')}`;
  }

  downloadPdf(): void {
    const current = this.invoice();

    if (!current || !this.currentOrderId || this.downloadBusy()) {
      return;
    }

    this.downloadBusy.set(true);

    this.invoiceService.downloadInvoice(this.currentOrderId).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');

        anchor.href = url;
        anchor.download = `ShoeKart-Invoice-${current.orderNumber || this.currentOrderId}.pdf`;

        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);

        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.downloadBusy.set(false);
      },
      error: error => {
        console.error('Invoice PDF download failed:', error);
        this.downloadBusy.set(false);
      }
    });
  }


}
