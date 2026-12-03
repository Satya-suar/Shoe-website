
import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { firstValueFrom, forkJoin, of, combineLatest } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import Swal from 'sweetalert2';

import { CartService } from '../../Common-Service/cart.service';
import { CheckoutApiService } from '../../Common-Service/checkout-api.service';
import { MyServiceService } from '../../Common-Service/my-service.service';
import { ProfileService } from '../../Common-Service/profile.service';
import { CustomerAddress } from '../../Common-Service/customer-address.service';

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
export class CheckoutComponent implements OnInit {

  // Services
  cart = inject(CartService);
  user = inject(ProfileService);

  private checkoutApi = inject(CheckoutApiService);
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

  // Use a method instead of computed here because
  // Reactive FormControl values are not Angular signals.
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

    // Load saved delivery addresses
    this.loadAddresses();

    // Detect normal checkout or direct Buy Now checkout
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

    // Fetch current product details from backend.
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

  // Place order - Buy Now and Cart Checkout
  async placeOrder(): Promise<void> {

    if (this.busy()) {
      return;
    }

    const lines = this.checkoutItems();
    const isDirectCheckout = this.isDirectCheckout;

    // Check products
    if (!lines.length) {

      await Swal.fire({
        icon: 'warning',
        title: 'No products',
        text: 'Please select a product before placing your order.',
        confirmButtonColor: '#e10b1f'
      });

      return;
    }

    // Validate delivery address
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

      // Validate product availability and quantities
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

      // Prepare backend request
      const request = {
        addressId,
        paymentMethod: 'COD',
        items: lines.map(item => ({
          productId: Number(item.id),
          quantity: Number(item.qty)
        }))
      };

      // Both Buy Now and Cart Checkout use the same API.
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

      // Clear cart only after successful cart checkout.
      if (!isDirectCheckout) {
        this.cart.clear();
      }

      // Read confirmation email result from backend.
      const emailSent = result?.emailSent === true;

      const emailMessage = result?.emailMessage ??
        (
          emailSent
            ? 'Order confirmation email sent successfully.'
            : 'Your order was placed, but the confirmation email could not be sent.'
        );

      // Show order and email status.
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

      // New orders are Pending, so show them in My Orders.
      // Invoice access remains restricted until Completed.
      await this.router.navigate(['/orders']);

    } catch (error: any) {

      console.error(
        'Checkout error:',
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
