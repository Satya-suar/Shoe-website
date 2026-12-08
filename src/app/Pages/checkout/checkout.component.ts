
import { CurrencyPipe } from '@angular/common';
import {
  Component,
  OnInit,
  OnDestroy,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { firstValueFrom, forkJoin, of, combineLatest } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import * as QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';

import { CartService } from '../../Common-Service/cart.service';
import { CheckoutApiService } from '../../Common-Service/checkout-api.service';
import { DemoPaymentApiService } from '../../Common-Service/demo-payment-api.service';
import { MyServiceService } from '../../Common-Service/my-service.service';
import { ProfileService } from '../../Common-Service/profile.service';
import { CustomerAddress } from '../../Common-Service/customer-address.service';

type PaymentMethod = 'COD' | 'DEMO_UPI';
type DemoPaymentResult = 'SUCCESS' | 'FAILED';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CurrencyPipe
  ],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.css'
})
export class CheckoutComponent implements OnInit, OnDestroy {

  cart = inject(CartService);
  user = inject(ProfileService);

  private checkoutApi = inject(CheckoutApiService);
  private demoPaymentApi = inject(DemoPaymentApiService);
  private api = inject(MyServiceService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  busy = signal(false);
  addressLoading = signal(false);
  addressError = signal('');
  checkoutError = signal('');

  isLoading = false;
  notFound = false;

  selectedPaymentMethod = signal<PaymentMethod>('COD');

  demoQrImage = signal('');
  demoQrPayload = signal('');
  demoTransactionReference = signal('');
  demoOrderId = signal<number | null>(null);
  demoOrderNumber = signal('');
  demoPaymentStatus = signal('');
  demoScanVerified = signal(false);
  demoScannerRunning = signal(false);
  demoScannerError = signal('');
  demoPaymentMessage = signal('');
  demoPaymentBusy = signal(false);

  private html5QrCode: Html5Qrcode | null = null;
  private scanInProgress = false;

  isDirectCheckout = false;
  directCheckoutItem: any = null;

  readonly addresses = computed(() => this.user.addresses());

  form = this.fb.group({
    addressId: this.fb.control<number | null>(
      null,
      Validators.required
    )
  });

  get f() {
    return this.form.controls;
  }

  selectedAddress(): CustomerAddress | null {
    const id = Number(this.form.controls.addressId.value);

    return this.addresses().find(
      address => address.addressId === id
    ) ?? null;
  }

  checkoutItems(): any[] {
    if (this.isDirectCheckout) {
      return this.directCheckoutItem
        ? [this.directCheckoutItem]
        : [];
    }

    return this.cart.items();
  }

  checkoutTotal(): number {
    return this.checkoutItems().reduce(
      (total, item) =>
        total + Number(item.price) * Number(item.qty),
      0
    );
  }

  ngOnInit(): void {

    this.loadAddresses();

    combineLatest([
      this.route.paramMap,
      this.route.queryParamMap
    ]).subscribe(([params, queryParams]) => {

      const id = Number(params.get('id'));

      if (id > 0) {

        this.isDirectCheckout = true;

        const quantity =
          Number(queryParams.get('quantity')) || 1;

        this.loadDirectProduct(
          id,
          Math.max(1, quantity)
        );

      } else {

        this.isDirectCheckout = false;
        this.directCheckoutItem = null;
        this.isLoading = false;
        this.notFound = false;

      }
    });
  }

  ngOnDestroy(): void {
    void this.stopScanner();
  }

  onPaymentMethodChange(value: PaymentMethod): void {

    this.selectedPaymentMethod.set(value);
    this.checkoutError.set('');

    if (value === 'COD') {
      void this.stopScanner();
      this.resetDemoPayment();
    }
  }

  loadAddresses(): void {

    this.addressLoading.set(true);
    this.addressError.set('');

    this.user.loadAddresses().subscribe({

      next: addresses => {

        this.addressLoading.set(false);

        const preferred =
          addresses.find(address => address.isDefault) ??
          addresses[0];

        this.form.controls.addressId.setValue(
          preferred?.addressId ?? null
        );
      },

      error: error => {

        this.addressLoading.set(false);

        this.addressError.set(
          error?.error?.message ??
          'Unable to load your saved addresses. Please try again.'
        );

      }
    });
  }

  onAddressChange(value: string): void {

    const id = Number(value);

    this.form.controls.addressId.setValue(
      Number.isFinite(id) && id > 0
        ? id
        : null
    );
  }

  loadDirectProduct(
    id: number,
    quantity: number
  ): void {

    this.isLoading = true;
    this.notFound = false;
    this.directCheckoutItem = null;

    this.api.getProductDetails(id).subscribe({

      next: (res: any) => {

        const product = res?.data ?? res;

        if (!product || !product.isStock) {

          this.directCheckoutItem = null;
          this.notFound = true;
          this.isLoading = false;

          return;
        }

        this.directCheckoutItem = {

          id: product.productId ?? id,

          name: product.productName,

          price: Number(product.price),

          image: product.productImage
            ? this.api.imageUrl + product.productImage
            : '',

          size: product.size != null
            ? String(product.size)
            : undefined,

          qty: quantity

        };

        this.isLoading = false;

      },

      error: error => {

        console.error(
          'Unable to load checkout product:',
          error
        );

        this.directCheckoutItem = null;
        this.notFound = true;
        this.isLoading = false;

      }
    });
  }

  private async validateProducts(
    lines: any[]
  ): Promise<{
    valid: boolean;
    message?: string;
  }> {

    if (!lines.length) {
      return {
        valid: false,
        message: 'Please select a product before placing your order.'
      };
    }

    if (lines.some(item => Number(item.qty) !== 1)) {
      return {
        valid: false,
        message:
          'Your current checkout API supports one pair per product in an order. Please update the quantity to 1 before continuing.'
      };
    }

    const ids = lines.map(item => Number(item.id));

    if (new Set(ids).size !== ids.length) {
      return {
        valid: false,
        message:
          'Your cart contains the same product more than once. Please keep only one entry for each product before checkout.'
      };
    }

    const details = await firstValueFrom(
      forkJoin(
        ids.map(id =>
          this.api.getProductDetails(id).pipe(
            map((response: any) =>
              response?.data ?? response ?? null
            ),
            catchError(() => of(null))
          )
        )
      )
    );

    for (let index = 0; index < details.length; index++) {

      const product = details[index];
      const line = lines[index];

      if (!product) {
        return {
          valid: false,
          message: `${line.name}: product details could not be loaded.`
        };
      }

      if (!product.isStock) {
        return {
          valid: false,
          message: `${line.name} is currently out of stock.`
        };
      }
    }

    return { valid: true };
  }

  async placeOrder(): Promise<void> {

    if (this.busy()) {
      return;
    }

    this.checkoutError.set('');

    if (this.selectedPaymentMethod() === 'DEMO_UPI') {
      await this.createDemoPayment();
      return;
    }

    await this.placeCodOrder();
  }

  // =========================================
  // COD ORDER - EXISTING API
  // =========================================

  private async placeCodOrder(): Promise<void> {

    if (this.busy()) {
      return;
    }

    const lines = this.checkoutItems();
    const isDirectCheckout = this.isDirectCheckout;

    if (!lines.length) {
      this.checkoutError.set(
        'Please select a product before placing your order.'
      );
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.checkoutError.set(
        'Please select a valid delivery address.'
      );
      return;
    }

    const addressId = Number(
      this.form.controls.addressId.value
    );

    const address = this.addresses().find(
      item => item.addressId === addressId
    );

    if (!address) {
      this.checkoutError.set(
        'Please select a valid saved delivery address.'
      );
      return;
    }

    this.busy.set(true);

    try {

      const validation = await this.validateProducts(lines);

      if (!validation.valid) {
        this.checkoutError.set(
          validation.message ?? 'Please check your order.'
        );
        return;
      }

      const request = {
        addressId,
        paymentMethod: 'COD',
        items: lines.map(item => ({
          productId: Number(item.id),
          quantity: Number(item.qty)
        }))
      };

      const response: any = await firstValueFrom(
        this.checkoutApi.placeOrder(request)
      );

      const result = response?.data ?? response;

      const orderId = Number(result?.orderId);

      if (!orderId || orderId <= 0) {
        throw new Error(
          response?.message ??
          'The server did not return a valid order ID.'
        );
      }

      if (!isDirectCheckout) {
        this.cart.clear();
      }

      await this.showOrderConfirmationToast(
        String(result?.orderNumber ?? orderId)
      );

      await this.router.navigate(['/orders']);

    } catch (error: any) {

      console.error('COD checkout error:', error);

      this.checkoutError.set(
        error?.error?.message ??
        error?.error?.title ??
        error?.message ??
        'Something went wrong while placing your order. Please try again.'
      );

    } finally {

      this.busy.set(false);

    }
  }

  // =========================================
  // CREATE DEMO PAYMENT QR
  // =========================================

  private async createDemoPayment(): Promise<void> {

    if (this.busy()) {
      return;
    }

    const lines = this.checkoutItems();

    this.checkoutError.set('');
    this.demoScannerError.set('');

    if (!lines.length) {
      this.checkoutError.set(
        'Please select a product before continuing.'
      );
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.checkoutError.set(
        'Please select a delivery address before continuing.'
      );
      return;
    }

    const addressId = Number(
      this.form.controls.addressId.value
    );

    if (!this.addresses().some(
      address => address.addressId === addressId
    )) {
      this.checkoutError.set(
        'Please select a valid saved delivery address.'
      );
      return;
    }

    this.busy.set(true);
    this.resetDemoPayment();

    try {

      const validation = await this.validateProducts(lines);

      if (!validation.valid) {
        this.checkoutError.set(
          validation.message ?? 'Please check your order.'
        );
        return;
      }

      const request = {
        addressId,
        items: lines.map(item => ({
          productId: Number(item.id),
          quantity: Number(item.qty)
        }))
      };

      const response: any = await firstValueFrom(
        this.demoPaymentApi.createDemoPayment(request)
      );

      const result = response?.data ?? response;

      if (
        response?.success === false ||
        !result?.qrPayload ||
        !result?.transactionReference
      ) {
        throw new Error(
          response?.message ??
          'Unable to create the demo payment QR code.'
        );
      }

      this.demoOrderId.set(Number(result.orderId));
      this.demoOrderNumber.set(String(result.orderNumber ?? ''));
      this.demoTransactionReference.set(
        String(result.transactionReference)
      );
      this.demoQrPayload.set(String(result.qrPayload));
      this.demoPaymentStatus.set(
        String(result.paymentStatus ?? 'Pending')
      );

      const qrImage = await QRCode.toDataURL(
        String(result.qrPayload),
        {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'H',
          color: {
            dark: '#111111',
            light: '#ffffff'
          }
        }
      );

      this.demoQrImage.set(qrImage);

      this.demoPaymentMessage.set(
        'Demo order created. Scan the QR code to continue the simulation.'
      );

    } catch (error: any) {

      console.error('Demo payment creation error:', error);

      this.checkoutError.set(
        error?.error?.message ??
        error?.error?.title ??
        error?.message ??
        'Unable to create demo payment. Please try again.'
      );

    } finally {

      this.busy.set(false);

    }
  }

  // =========================================
  // START CAMERA SCANNER
  // =========================================

  async startScanner(): Promise<void> {

    if (this.demoScannerRunning() || this.scanInProgress) {
      return;
    }

    this.demoScannerError.set('');

    if (!this.demoQrPayload()) {
      this.demoScannerError.set(
        'Create a demo QR code before starting the scanner.'
      );
      return;
    }

    try {

      this.html5QrCode = new Html5Qrcode('demo-qr-reader');

      await this.html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: {
            width: 250,
            height: 250
          },
          aspectRatio: 1
        },
        (decodedText: string) => {
          void this.handleScannedQr(decodedText);
        },
        () => {
          // Ignore continuous camera scan misses.
        }
      );

      this.demoScannerRunning.set(true);

    } catch (error: any) {

      console.error('QR scanner error:', error);

      this.demoScannerError.set(
        error?.message ??
        'Unable to start the camera. Please allow camera permission and try again.'
      );

      this.demoScannerRunning.set(false);
      this.html5QrCode = null;
    }
  }

  // =========================================
  // STOP CAMERA SCANNER
  // =========================================

  async stopScanner(): Promise<void> {

    if (!this.html5QrCode) {
      this.demoScannerRunning.set(false);
      return;
    }

    try {

      if (this.demoScannerRunning()) {
        await this.html5QrCode.stop();
      }

      this.html5QrCode.clear();

    } catch (error) {

      console.warn('Scanner cleanup:', error);

    } finally {

      this.html5QrCode = null;
      this.demoScannerRunning.set(false);

    }
  }

  // =========================================
  // VALIDATE SCANNED QR
  // =========================================

  private async handleScannedQr(
    decodedText: string
  ): Promise<void> {

    if (this.scanInProgress || this.demoScanVerified()) {
      return;
    }

    this.scanInProgress = true;

    try {

      if (decodedText.trim() !== this.demoQrPayload()) {
        this.demoScannerError.set(
          'This QR code does not match the current LuxeKart demo order.'
        );
        return;
      }

      const response: any = await firstValueFrom(
        this.demoPaymentApi.scanDemoQr({
          qrPayload: decodedText.trim()
        })
      );

      const result = response?.data ?? response;

      if (
        response?.success === false ||
        result?.paymentStatus !== 'Pending'
      ) {
        throw new Error(
          response?.message ??
          'This demo payment is not available for scanning.'
        );
      }

      this.demoScanVerified.set(true);
      this.demoPaymentStatus.set('Pending');

      this.demoPaymentMessage.set(
        'QR code verified. Choose a simulated payment result below.'
      );

      await this.stopScanner();

    } catch (error: any) {

      console.error('Demo QR scan validation error:', error);

      this.demoScannerError.set(
        error?.error?.message ??
        error?.message ??
        'Unable to verify this QR code.'
      );

    } finally {

      this.scanInProgress = false;

    }
  }

  // =========================================
  // CONFIRM DEMO PAYMENT
  // =========================================

  async confirmDemoPayment(
    result: DemoPaymentResult
  ): Promise<void> {

    if (this.demoPaymentBusy()) {
      return;
    }

    this.checkoutError.set('');

    if (!this.demoQrPayload() || !this.demoScanVerified()) {
      this.demoScannerError.set(
        'Please scan and verify the current demo QR code before confirming the simulation.'
      );
      return;
    }

    this.demoPaymentBusy.set(true);

    try {

      const response: any = await firstValueFrom(
        this.demoPaymentApi.confirmDemoPayment({
          qrPayload: this.demoQrPayload(),
          result
        })
      );

      const data = response?.data ?? response;

      if (
        response?.success === false ||
        !data?.paymentStatus
      ) {
        throw new Error(
          response?.message ??
          'Unable to update the demo payment status.'
        );
      }

      this.demoPaymentStatus.set(
        String(data.paymentStatus)
      );

      if (
        result === 'SUCCESS' &&
        String(data.paymentStatus).toLowerCase() === 'succeeded'
      ) {

        if (!this.isDirectCheckout) {
          this.cart.clear();
        }

        this.demoPaymentMessage.set(
          'Demo payment successful. Your order has been created.'
        );

        await this.showOrderConfirmationToast(
          String(
            data.orderNumber ??
            this.demoOrderNumber()
          )
        );

        await this.router.navigate(['/orders']);

      } else {

        this.demoPaymentMessage.set(
          'Demo payment marked as failed. No real payment was attempted. Your cart has not been cleared.'
        );

      }

    } catch (error: any) {

      console.error('Demo payment confirmation error:', error);

      this.checkoutError.set(
        error?.error?.message ??
        error?.error?.title ??
        error?.message ??
        'Unable to confirm the demo payment.'
      );

    } finally {

      this.demoPaymentBusy.set(false);

    }
  }

  // =========================================
  // LUXEKART SUCCESS TOAST ONLY
  // =========================================

  private async showOrderConfirmationToast(
    orderNumber: string
  ): Promise<void> {

    const Swal = (await import('sweetalert2')).default;

    await Swal.fire({

      toast: true,

      position: 'top-end',

      icon: 'success',

      title: 'Order Confirmed',

      html: `
        <div class="lk-toast-content">
          <p>Thank you for shopping with LuxeKart.</p>
          <strong>Order #${this.escapeHtml(orderNumber)}</strong>
        </div>
      `,

      showConfirmButton: false,

      timer: 2800,

      timerProgressBar: true,

      background: '#151010',

      color: '#ffffff',

      customClass: {
        popup: 'luxekart-order-toast',
        title: 'luxekart-toast-title',
        htmlContainer: 'luxekart-toast-message',
        timerProgressBar: 'luxekart-toast-progress'
      }

    });
  }

  // =========================================
  // RESET DEMO PAYMENT
  // =========================================

  private resetDemoPayment(): void {

    this.demoQrImage.set('');
    this.demoQrPayload.set('');
    this.demoTransactionReference.set('');
    this.demoOrderId.set(null);
    this.demoOrderNumber.set('');
    this.demoPaymentStatus.set('');
    this.demoScanVerified.set(false);
    this.demoScannerError.set('');
    this.demoPaymentMessage.set('');

  }

  private escapeHtml(value: string): string {

    return String(value).replace(/[&<>"']/g, character => {

      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      };

      return entities[character];

    });
  }
}
