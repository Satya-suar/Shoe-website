
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CheckoutApiService } from '../../Common-Service/checkout-api.service';
import { MyServiceService } from '../../Common-Service/my-service.service';
import { RevealDirective } from '../../Shared/reveal.directive';

type DateRange = 'all' | '7' | '30' | '90';
type OrderSort = 'newest' | 'oldest' | 'price-desc' | 'price-asc';

@Component({
  selector: 'app-order-details',
  imports: [CurrencyPipe, DatePipe, RouterLink, RevealDirective],
  templateUrl: './order-details.component.html',
  styleUrl: './order-details.component.css'
})
export class OrderDetailsComponent implements OnInit {

  private checkoutApi = inject(CheckoutApiService);
  private router = inject(Router);
  private myService = inject(MyServiceService);

  // Order data
  orders = signal<any[]>([]);

  // Loading states
  isLoading = signal(true);
  loadFailed = signal(false);

  // Product image URL
  imageUrl = this.myService.imageUrl;

  // Search and filter states
  search = signal('');
  range = signal<DateRange>('all');
  brand = signal('');
  sortBy = signal<OrderSort>('newest');

  // Available date ranges
  readonly ranges: { value: DateRange; label: string }[] = [
    { value: 'all', label: 'All time' },
    { value: '7', label: 'Last 7 days' },
    { value: '30', label: 'Last 30 days' },
    { value: '90', label: 'Last 90 days' }
  ];

  // Get all available brands from orders
  brands = computed(() => {

    const values = this.orders().flatMap(order =>
      (order.items ?? []).map((item: any) => item.brandName)
    );

    return [...new Set(values.filter(Boolean))].sort() as string[];
  });

  // Calculate total spent
  totalSpent = computed(() =>
    this.orders().reduce(
      (sum, order) => sum + Number(order.totalAmount ?? 0),
      0
    )
  );

  // Search, filter and sort orders
  visible = computed(() => {

    const term = this.search().trim().toLowerCase();
    const selectedRange = this.range();
    const selectedBrand = this.brand();

    const cutoff = selectedRange === 'all'
      ? 0
      : Date.now() - Number(selectedRange) * 86400000;

    let list = this.orders().filter(order => {

      const items = order.items ?? [];

      // Brand filter
      if (
        selectedBrand &&
        !items.some((item: any) => item.brandName === selectedBrand)
      ) {
        return false;
      }

      // Date filter
      const orderTime = new Date(order.orderDate).getTime();

      if (cutoff && (!orderTime || orderTime < cutoff)) {
        return false;
      }

      // Search filter
      if (!term) {
        return true;
      }

      const itemText = items.map((item: any) =>
        `${item.productName ?? ''} ${item.brandName ?? ''}`
      ).join(' ');

      const searchable = [
        order.orderNumber,
        order.customerName,
        order.address,
        order.orderStatus,
        itemText
      ].join(' ').toLowerCase();

      return searchable.includes(term);
    });

    // Sorting
    const sort = this.sortBy();

    list = [...list].sort((a, b) => {

      if (sort === 'price-asc') {
        return Number(a.totalAmount) - Number(b.totalAmount);
      }

      if (sort === 'price-desc') {
        return Number(b.totalAmount) - Number(a.totalAmount);
      }

      const first = new Date(a.orderDate).getTime();
      const second = new Date(b.orderDate).getTime();

      return sort === 'newest'
        ? second - first
        : first - second;
    });

    return list;
  });

  // Check whether any filters are active
  filtersActive = computed(() =>
    !!(
      this.search() ||
      this.brand() ||
      this.range() !== 'all'
    )
  );

  ngOnInit(): void {
    this.loadOrders();
  }

  // Load customer orders
  loadOrders(): void {

    this.isLoading.set(true);
    this.loadFailed.set(false);

    this.checkoutApi.getMyOrders().subscribe({

      next: (response: any) => {

        const data = response?.data ?? response;

        this.orders.set(
          Array.isArray(data)
            ? data.map((order: any) => ({
                ...order,
                items: Array.isArray(order.items)
                  ? order.items
                  : []
              }))
            : []
        );

        this.isLoading.set(false);
      },

      error: (error: any) => {

        console.error('Unable to load orders:', error);

        this.loadFailed.set(true);
        this.isLoading.set(false);
      }

    });
  }

  // Reset all filters
  resetFilters(): void {

    this.search.set('');
    this.range.set('all');
    this.brand.set('');
    this.sortBy.set('newest');
  }

  // Get first product in an order
  getFirstItem(order: any): any | null {

    return order?.items?.length
      ? order.items[0]
      : null;
  }

  // Calculate total quantity of products
  getOrderItemCount(order: any): number {

    return (order?.items ?? []).reduce(
      (total: number, item: any) =>
        total + Number(item.quantity ?? 0),
      0
    );
  }

  // Get complete product image URL
  getImage(image: string | null | undefined): string {

    if (!image) {
      return 'assets/images/product-placeholder.png';
    }

    if (/^https?:\/\//i.test(image)) {
      return image;
    }

    return `${this.imageUrl.replace(/\/$/, '')}/${image.replace(/^\//, '')}`;
  }

  // Check whether invoice is available
  // Only Completed orders can access invoices
  isInvoiceAvailable(order: any): boolean {

    return (
      String(order?.orderStatus ?? '')
        .trim()
        .toLowerCase() === 'completed'
    );
  }

  // Navigate to invoice page
  openInvoice(order: any): void {

    // Prevent opening invoice for incomplete orders
    if (!this.isInvoiceAvailable(order)) {

      console.warn(
        'Invoice is available only after order completion.',
        order
      );

      return;
    }

    const orderId = Number(order?.orderId);

    if (!orderId) {

      console.error('Order ID is missing:', order);

      return;
    }

    this.router.navigate(['/invoice', orderId]);
  }

}
