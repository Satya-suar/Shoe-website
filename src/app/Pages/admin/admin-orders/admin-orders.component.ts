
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
  warningMessage = '';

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

  // ---------- Forward-only status options ----------
  getAvailableStatuses(currentStatus: string): string[] {
    const statusOrder = [
      'Pending',
      'Confirmed',
      'Processing',
      'Shipped',
      'Delivered',
      'Completed'
    ];

    const current = (currentStatus || 'Pending').toLowerCase();

    // Completed and Cancelled are final statuses
    if (current === 'completed' || current === 'cancelled') {
      return [
        currentStatus || 'Pending'
      ];
    }

    const currentIndex = statusOrder.findIndex(
      status => status.toLowerCase() === current
    );

    if (currentIndex === -1) {
      return [currentStatus || 'Pending'];
    }

    // Show current status and all statuses after it
    return [
      ...statusOrder.slice(currentIndex),
      'Cancelled'
    ];
  }

  // ---------- Pagination ----------
  get safePage(): number {
    const last = Math.max(
      1,
      Math.ceil(this.filteredOrders.length / this.pageSize)
    );

    return Math.min(this.page, last);
  }

  get pagedOrders(): any[] {
    const start = (this.safePage - 1) * this.pageSize;
    return this.filteredOrders.slice(start, start + this.pageSize);
  }

  onPageChange(p: number): void {
    this.page = p;
  }

  get totalPages(): number {
    return Math.max(
      1,
      Math.ceil(this.filteredOrders.length / this.pageSize)
    );
  }

  get rangeFrom(): number {
    return this.filteredOrders.length
      ? (this.safePage - 1) * this.pageSize + 1
      : 0;
  }

  get rangeTo(): number {
    return Math.min(
      this.safePage * this.pageSize,
      this.filteredOrders.length
    );
  }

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

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    if (end < last - 1) pages.push(0);

    pages.push(last);

    return pages;
  }

  // ---------- Load Orders ----------
  loadOrders(): void {
    this.loading = true;
    this.errorMessage = '';

    this.service.getAdminOrders().subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          this.orders = [];
          this.filteredOrders = [];

          this.errorMessage =
            response.message || 'Unable to load orders.';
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

  // ---------- Filters ----------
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

    this.page = this.safePage;
  }

  onSearchChange(): void {
    this.page = 1;
    this.applyFilters();
  }

  onStatusFilterChange(): void {
    this.page = 1;
    this.applyFilters();
  }

  // ---------- Order Details ----------
  openOrderDetails(order: any): void {
    this.selectedOrder = null;
    this.detailsLoading = true;

    this.service.getAdminOrderById(order.orderId).subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          this.errorMessage =
            response.message || 'Unable to load order details.';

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

  // ---------- Update Order Status + Email ----------
  updateOrderStatus(order: any, newStatus: string): void {
    if (!order?.orderId || !newStatus) {
      return;
    }

    const previousStatus = order.orderStatus || 'Pending';

    if (
      previousStatus.toLowerCase() === newStatus.toLowerCase()
    ) {
      return;
    }

    const availableStatuses =
      this.getAvailableStatuses(previousStatus);

    const isAllowed = availableStatuses.some(
      status => status.toLowerCase() === newStatus.toLowerCase()
    );

    // Extra frontend protection
    if (!isAllowed) {
      order.orderStatus = previousStatus;

      this.errorMessage =
        'You cannot move an order to a previous status.';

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
    this.warningMessage = '';

    this.service.updateAdminOrderStatus(
      order.orderId,
      newStatus
    ).subscribe({
      next: (response: any) => {
        if (response?.success === false) {
          order.orderStatus = previousStatus;

          this.errorMessage =
            response.message || 'Unable to update order status.';
        } else {
          const data = response?.data ?? response;

          const updatedStatus =
            data?.currentStatus ||
            data?.CurrentStatus ||
            newStatus;

          const emailSent =
            data?.emailSent ??
            data?.EmailSent ??
            false;

          const emailMessage =
            data?.emailMessage ||
            data?.EmailMessage ||
            '';

          order.orderStatus = updatedStatus;

          if (
            this.selectedOrder &&
            this.selectedOrder.orderId === order.orderId
          ) {
            this.selectedOrder.orderStatus = updatedStatus;

            this.selectedOrder.canViewInvoice =
              data?.canViewInvoice ??
              data?.CanViewInvoice ??
              updatedStatus.toLowerCase() === 'completed';
          }

          if (emailSent) {
            this.successMessage =
              `Order ${order.orderNumber} status updated to ${updatedStatus}. Customer notification email sent successfully.`;
          } else {
            // Same status is not expected here because the method
            // returns early, but handle the API response safely.
            this.warningMessage =
              emailMessage ||
              `Order ${order.orderNumber} was updated, but the customer notification email could not be sent.`;
          }

          this.applyFilters();
        }

        this.updatingStatus = false;
      },

      error: (error: any) => {
        order.orderStatus = previousStatus;

        this.errorMessage =
          error?.error?.message ||
          'Unable to update order status.';

        this.updatingStatus = false;
      }
    });
  }

  // ---------- Status Styling ----------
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

  // ---------- Formatting ----------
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

  // ---------- Dashboard Statistics ----------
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

  // ---------- Track By ----------
  trackByOrderId(index: number, order: any): number {
    return order.orderId;
  }

  trackByItem(index: number, item: any): number {
    return item.productId || index;
  }
}
