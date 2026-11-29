import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MyServiceService } from '../../../Common-Service/my-service.service';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-orders.component.html',
  styleUrl: './admin-orders.component.css'
})
export class AdminOrdersComponent implements OnInit {

  public service = inject(MyServiceService);

  orders: any[] = [];
  filteredOrders: any[] = [];

  selectedOrder: any = null;

  searchText = '';
  selectedStatus = 'All';

  loading = false;
  detailsLoading = false;
  updatingStatus = false;

  errorMessage = '';
  successMessage = '';

  // ---------- Pagination (10 orders per page) ----------
  page = 1;
  readonly pageSize = 10;

  statuses = [
    'Pending',
    'Confirmed',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
    'Completed'
  ];

  ngOnInit(): void {
    this.loadOrders();
  }

  /** current page, clamped so it is always valid after filter/status changes */
  get safePage(): number {
    const last = Math.max(1, Math.ceil(this.filteredOrders.length / this.pageSize));
    return Math.min(this.page, last);
  }

  /** the 10 orders shown on the current page */
  get pagedOrders(): any[] {
    const start = (this.safePage - 1) * this.pageSize;
    return this.filteredOrders.slice(start, start + this.pageSize);
  }

  onPageChange(p: number): void {
    this.page = p;
  }

  // ---------- Custom pagination helpers ----------
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredOrders.length / this.pageSize));
  }

  get rangeFrom(): number {
    return this.filteredOrders.length ? (this.safePage - 1) * this.pageSize + 1 : 0;
  }

  get rangeTo(): number {
    return Math.min(this.safePage * this.pageSize, this.filteredOrders.length);
  }

  /** page numbers to show; 0 means an ellipsis (…) */
  get pageNumbers(): number[] {
    const last = this.totalPages;
    const cur = this.safePage;

    if (last <= 7) {
      return Array.from({ length: last }, (_, i) => i + 1);
    }

    const pages: number[] = [1];
    const start = Math.max(2, cur - 1);
    const end = Math.min(last - 1, cur + 1);

    if (start > 2) pages.push(0);
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < last - 1) pages.push(0);

    pages.push(last);
    return pages;
  }

  loadOrders(): void {
    this.loading = true;
    this.errorMessage = '';

    this.service.getAdminOrders().subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          this.orders = [];
          this.filteredOrders = [];
          this.errorMessage = response.message || 'Unable to load orders.';
        } else {
          const data = response?.data ?? response;

          this.orders = Array.isArray(data)
            ? data
            : data?.orders ?? [];

          this.applyFilters();
        }

        this.loading = false;
      },
      error: (error: any) => {
        this.loading = false;
        this.errorMessage =
          error?.error?.message ||
          'Unable to load orders. Please check your login and API connection.';
      }
    });
  }

  applyFilters(): void {
    const search = this.searchText.trim().toLowerCase();

    this.filteredOrders = this.orders.filter((order: any) => {
      const matchesSearch =
        !search ||
        String(order.orderNumber || '').toLowerCase().includes(search) ||
        String(order.customerName || '').toLowerCase().includes(search) ||
        String(order.email || '').toLowerCase().includes(search) ||
        String(order.mobileNumber || '').toLowerCase().includes(search);

      const matchesStatus =
        this.selectedStatus === 'All' ||
        String(order.orderStatus || '').toLowerCase() ===
          this.selectedStatus.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }

  onSearchChange(): void {
    this.page = 1;
    this.applyFilters();
  }

  onStatusFilterChange(): void {
    this.page = 1;
    this.applyFilters();
  }

  openOrderDetails(order: any): void {
    this.selectedOrder = null;
    this.detailsLoading = true;

    this.service.getAdminOrderById(order.orderId).subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          this.errorMessage = response.message || 'Unable to load order details.';
          this.selectedOrder = order;
        } else {
          this.selectedOrder = response?.data ?? response;
        }

        this.detailsLoading = false;
      },
      error: (error: any) => {
        this.detailsLoading = false;
        this.errorMessage =
          error?.error?.message || 'Unable to load order details.';
      }
    });
  }

  closeOrderDetails(): void {
    this.selectedOrder = null;
  }

  updateOrderStatus(order: any, newStatus: string): void {
    if (!order?.orderId || !newStatus) {
      return;
    }

    const previousStatus = order.orderStatus;

    if (previousStatus === newStatus) {
      return;
    }

    const confirmed = window.confirm(
      `Change order ${order.orderNumber} status from ${previousStatus} to ${newStatus}?`
    );

    if (!confirmed) {
      order.orderStatus = previousStatus;
      return;
    }

    this.updatingStatus = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.service.updateAdminOrderStatus(order.orderId, newStatus).subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          order.orderStatus = previousStatus;
          this.errorMessage =
            response.message || 'Unable to update order status.';
        } else {
          const updatedStatus =
            response?.data?.currentStatus ||
            response?.data?.CurrentStatus ||
            newStatus;

          order.orderStatus = updatedStatus;

          if (
            this.selectedOrder &&
            this.selectedOrder.orderId === order.orderId
          ) {
            this.selectedOrder.orderStatus = updatedStatus;
            this.selectedOrder.canViewInvoice =
              response?.data?.canViewInvoice ??
              response?.data?.CanViewInvoice ??
              updatedStatus === 'Completed';
          }

          this.successMessage = 'Order status updated successfully.';
          this.applyFilters();
        }

        this.updatingStatus = false;
      },
      error: (error: any) => {
        order.orderStatus = previousStatus;

        this.errorMessage =
          error?.error?.message || 'Unable to update order status.';

        this.updatingStatus = false;
      }
    });
  }

  getStatusClass(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'completed':
      case 'delivered':
        return 'status-success';

      case 'confirmed':
      case 'processing':
        return 'status-info';

      case 'shipped':
        return 'status-primary';

      case 'pending':
        return 'status-warning';

      case 'cancelled':
        return 'status-danger';

      default:
        return 'status-default';
    }
  }

  formatDate(date: any): string {
    if (!date) {
      return '—';
    }

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) {
      return '—';
    }

    return parsedDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  formatAmount(amount: any): string {
    return Number(amount || 0).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    });
  }

  get totalOrders(): number {
    return this.orders.length;
  }

  get pendingOrders(): number {
    return this.orders.filter(
      order => order.orderStatus?.toLowerCase() === 'pending'
    ).length;
  }

  get completedOrders(): number {
    return this.orders.filter(
      order =>
        order.orderStatus?.toLowerCase() === 'completed' ||
        order.orderStatus?.toLowerCase() === 'delivered'
    ).length;
  }

  get totalRevenue(): number {
    return this.orders
      .filter(order =>
        ['completed', 'delivered'].includes(
          (order.orderStatus || '').toLowerCase()
        )
      )
      .reduce(
        (total, order) => total + Number(order.totalAmount || 0),
        0
      );
  }

  trackByOrderId(index: number, order: any): number {
    return order.orderId;
  }

  trackByItem(index: number, item: any): number {
    return item.productId || index;
  }
}