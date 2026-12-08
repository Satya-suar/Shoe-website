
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

import Swal from 'sweetalert2';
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

  // Services
  cart = inject(CartService);
  user = inject(ProfileService);

  private checkoutApi = inject(CheckoutApiService);
  private demoPaymentApi = inject(DemoPaymentApiService);
  private api = inject(MyServiceService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  // Loading states
  busy = signal(false);
  addressLoading = signal(false);
  addressError = signal('');

  isLoading = false;
  notFound = false;

  // Payment selection
  selectedPaymentMethod = signal<PaymentMethod>('COD');

  // Demo UPI states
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

  // Direct checkout / Buy Now
  isDirectCheckout = false;
  directCheckoutItem: any = null;

  // Saved addresses
  readonly addresses = computed(() => this.user.addresses());

  // Checkout form
  form = this.fb.group({
    addressId: this.fb.control<number | null>(
      null,
      Validators.required
    )
  });

  get f() {
    return this.form.controls;
  }

  // Selected delivery address
  selectedAddress(): CustomerAddress | null {
    const id = Number(this.form.controls.addressId.value);

    return this.addresses().find(
      address => address.addressId === id
    ) ?? null;
  }

  // Get products for checkout
  checkoutItems(): any[] {
    if (this.isDirectCheckout) {
      return this.directCheckoutItem
        ? [this.directCheckoutItem]
        : [];
    }

    return this.cart.items();
  }

  // Calculate checkout total
  checkoutTotal(): number {
    return this.checkoutItems().reduce(
      (total, item) =>
        total + Number(item.price) * Number(item.qty),
      0
    );
  }

  // Component initialization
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

  // Clean up the camera when leaving the checkout page
  ngOnDestroy(): void {
    void this.stopScanner();
  }

  // Change payment method
  onPaymentMethodChange(value: PaymentMethod): void {

    this.selectedPaymentMethod.set(value);

    // Stop camera and clear an unfinished demo session
    if (value === 'COD') {
      void this.stopScanner();
      this.resetDemoPayment();
    }
  }

  // Load saved customer addresses
  loadAddresses(): void {

    this.addressLoading.set(true);
    this.addressError.set('');

    this.user.loadAddresses().subscribe({

      next: addresses => {

        this.addressLoading.set(false);

        const preferred =
          addresses.find(address => address.isDefault) ??
          addresses[0];

        if (preferred) {
          this.form.controls.addressId.setValue(
            preferred.addressId
          );
        } else {
          this.form.controls.addressId.setValue(null);
        }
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

  // Handle address selection
  onAddressChange(value: string): void {

    const id = Number(value);

    this.form.controls.addressId.setValue(
      Number.isFinite(id) && id > 0
        ? id
        : null
    );
  }

  // Load product for direct checkout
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

  // Validate products before placing an order
  private async validateProducts(
    lines: any[]
  ): Promise<{
    valid: boolean;
    message?: string;
  }> {

    if (!lines.length) {

      return {
        valid: false,
        message:
          'Please select a product before placing your order.'
      };

    }

    // Current backend supports quantity exactly 1.
    if (
      lines.some(
        item => Number(item.qty) !== 1
      )
    ) {

      return {
        valid: false,
        message:
          'Your current checkout API supports one pair per product in an order. Please update the quantity to 1 before continuing.'
      };

    }

    const ids = lines.map(
      item => Number(item.id)
    );

    // Duplicate products are not allowed by the backend.
    if (
      new Set(ids).size !== ids.length
    ) {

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

            map(
              (response: any) =>
                response?.data ?? response ?? null
            ),

            catchError(() => of(null))

          )

        )

      )

    );

    for (
      let index = 0;
      index < details.length;
      index++
    ) {

      const product = details[index];
      const line = lines[index];

      if (!product) {

        return {
          valid: false,
          message:
            `${line.name}: product details could not be loaded.`
        };

      }

      if (!product.isStock) {

        return {
          valid: false,
          message:
            `${line.name} is currently out of stock.`
        };

      }
    }

    return {
      valid: true
    };
  }

  // Main checkout button
  async placeOrder(): Promise<void> {

    if (this.busy()) {
      return;
    }

    if (this.selectedPaymentMethod() === 'DEMO_UPI') {
      await this.createDemoPayment();
      return;
    }

    // Existing COD flow
    await this.placeCodOrder();
  }

  // Existing COD order flow - kept separate and unchanged
  private async placeCodOrder(): Promise<void> {

    if (this.busy()) {
      return;
    }

    const lines = this.checkoutItems();
    const isDirectCheckout = this.isDirectCheckout;

    if (!lines.length) {

      await Swal.fire({
        icon: 'warning',
        title: 'No products',
        text: 'Please select a product before placing your order.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    if (this.form.invalid) {

      this.form.markAllAsTouched();

      await Swal.fire({
        icon: 'warning',
        title: 'Select delivery address',
        text: 'Please select one of your saved delivery addresses or add a new address from your profile.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    const addressId = Number(
      this.form.controls.addressId.value
    );

    const address = this.addresses().find(
      item => item.addressId === addressId
    );

    if (!address) {

      await Swal.fire({
        icon: 'warning',
        title: 'Invalid address',
        text: 'Please select a valid saved delivery address.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    this.busy.set(true);

    try {

      const validation =
        await this.validateProducts(lines);

      if (!validation.valid) {

        await Swal.fire({
          icon: 'warning',
          title: 'Please check your order',
          text: validation.message,
          confirmButtonColor: '#e10b1f'
        });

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

      const emailSent = result?.emailSent === true;

      const emailMessage = result?.emailMessage ??
        (
          emailSent
            ? 'Order confirmation email sent successfully.'
            : 'Your order was placed, but the confirmation email could not be sent.'
        );

      await Swal.fire({

        icon: 'success',

        title: 'Order placed successfully!',

        html: `
          <div style="text-align:center">
            <p>Your LuxeKart order has been placed successfully.</p>

            <p style="margin:12px 0">
              <strong>Order Number:</strong>
              ${this.escapeHtml(result?.orderNumber ?? String(orderId))}
            </p>

            <p style="color:${emailSent ? '#198754' : '#d97706'};font-weight:600">
              <i class="bi ${emailSent ? 'bi-envelope-check-fill' : 'bi-envelope-exclamation-fill'}"></i>
              ${this.escapeHtml(emailMessage)}
            </p>
          </div>
        `,

        confirmButtonText: 'View my orders',

        confirmButtonColor: '#e10b1f',

        allowOutsideClick: false

      });

      await this.router.navigate(['/orders']);

    } catch (error: any) {

      console.error(
        'COD checkout error:',
        error
      );

      const message =
        error?.error?.message ??
        error?.error?.title ??
        error?.message ??
        'Something went wrong while placing your order. Please try again.';

      await Swal.fire({
        icon: 'error',
        title: 'Order failed',
        text: message,
        confirmButtonColor: '#e10b1f'
      });

    } finally {

      this.busy.set(false);

    }
  }

  // Create a demo UPI order and generate its QR code
  private async createDemoPayment(): Promise<void> {

    if (this.busy()) {
      return;
    }

    const lines = this.checkoutItems();

    if (!lines.length) {

      await Swal.fire({
        icon: 'warning',
        title: 'No products',
        text: 'Please select a product before continuing.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    if (this.form.invalid) {

      this.form.markAllAsTouched();

      await Swal.fire({
        icon: 'warning',
        title: 'Select delivery address',
        text: 'Please select a delivery address before continuing.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    const addressId = Number(
      this.form.controls.addressId.value
    );

    if (!this.addresses().some(
      address => address.addressId === addressId
    )) {

      await Swal.fire({
        icon: 'warning',
        title: 'Invalid address',
        text: 'Please select a valid saved delivery address.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    this.busy.set(true);
    this.resetDemoPayment();

    try {

      const validation =
        await this.validateProducts(lines);

      if (!validation.valid) {

        await Swal.fire({
          icon: 'warning',
          title: 'Please check your order',
          text: validation.message,
          confirmButtonColor: '#e10b1f'
        });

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

      // This is a LuxeKart demo payload, not a UPI payment URI.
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

      console.error(
        'Demo payment creation error:',
        error
      );

      await Swal.fire({
        icon: 'error',
        title: 'Unable to create demo payment',
        text:
          error?.error?.message ??
          error?.error?.title ??
          error?.message ??
          'Please try again.',
        confirmButtonColor: '#e10b1f'
      });

    } finally {

      this.busy.set(false);

    }
  }

  // Start the in-app QR camera scanner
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

  // Stop the camera scanner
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

  // Validate scanned QR code with the backend
  private async handleScannedQr(decodedText: string): Promise<void> {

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

  // Simulate the demo payment result
  async confirmDemoPayment(
    result: DemoPaymentResult
  ): Promise<void> {

    if (this.demoPaymentBusy()) {
      return;
    }

    if (!this.demoQrPayload() || !this.demoScanVerified()) {

      await Swal.fire({
        icon: 'warning',
        title: 'Scan the QR code first',
        text: 'Please scan and verify the current demo QR code before confirming the simulation.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    const confirmation = await Swal.fire({

      icon: 'question',

      title: result === 'SUCCESS'
        ? 'Simulate successful payment?'
        : 'Simulate failed payment?',

      text: result === 'SUCCESS'
        ? 'This will mark the demo transaction as successful. No real money will be transferred.'
        : 'This will mark the demo transaction as failed. No real payment will be attempted.',

      showCancelButton: true,

      confirmButtonText: result === 'SUCCESS'
        ? 'Simulate success'
        : 'Simulate failure',

      cancelButtonText: 'Cancel',

      confirmButtonColor: result === 'SUCCESS'
        ? '#198754'
        : '#e10b1f'

    });

    if (!confirmation.isConfirmed) {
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

        // Clear cart only after simulated success.
        // Buy Now does not use the cart.
        if (!this.isDirectCheckout) {
          this.cart.clear();
        }

        this.demoPaymentMessage.set(
          'Demo payment successful. Your order has been created.'
        );

        await Swal.fire({

          icon: 'success',

          title: 'Demo payment successful!',

          html: `
            <p>Your simulated LuxeKart payment was successful.</p>
            <p><strong>Order Number:</strong>
            ${this.escapeHtml(data.orderNumber ?? this.demoOrderNumber())}</p>
            <p><strong>Transaction:</strong>
            ${this.escapeHtml(data.transactionReference ?? this.demoTransactionReference())}</p>
            <p style="color:#d97706;font-weight:600">
              This was a demo transaction. No real money was transferred.
            </p>
          `,

          confirmButtonText: 'View my orders',

          confirmButtonColor: '#e10b1f',

          allowOutsideClick: false

        });

        await this.router.navigate(['/orders']);

      } else {

        this.demoPaymentMessage.set(
          'Demo payment marked as failed. No real payment was attempted. Your cart has not been cleared.'
        );

        await Swal.fire({

          icon: 'error',

          title: 'Demo payment failed',

          text: 'The simulated transaction was marked as failed. You can start checkout again.',

          confirmButtonColor: '#e10b1f'

        });

      }

    } catch (error: any) {

      console.error('Demo payment confirmation error:', error);

      await Swal.fire({
        icon: 'error',
        title: 'Demo payment error',
        text:
          error?.error?.message ??
          error?.error?.title ??
          error?.message ??
          'Unable to confirm the demo payment.',
        confirmButtonColor: '#e10b1f'
      });

    } finally {

      this.demoPaymentBusy.set(false);

    }
  }

  // Reset the current demo payment UI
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

  // Prevent API-provided text from being interpreted as HTML in SweetAlert.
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
