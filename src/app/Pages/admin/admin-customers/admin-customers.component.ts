import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MyServiceService } from '../../../Common-Service/my-service.service';

@Component({
  selector: 'app-admin-customers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-customers.component.html',
  styleUrl: './admin-customers.component.css'
})
export class AdminCustomersComponent implements OnInit {

  private service = inject(MyServiceService);

  customers = signal<any[]>([]);
  selectedCustomer = signal<any | null>(null);

  searchText = '';
  loading = signal(false);
  detailsLoading = signal(false);
  statusUpdating = signal(false);

  error = signal('');
  success = signal('');

  // ---------- Pagination (10 customers per page) ----------
  page = signal(1);
  readonly pageSize = 10;

  /** current page, clamped so it is always valid after search/refresh */
  safePage = computed(() => {
    const last = Math.max(1, Math.ceil(this.customers().length / this.pageSize));
    return Math.min(this.page(), last);
  });

  /** the 10 customers shown on the current page */
  pagedCustomers = computed(() => {
    const start = (this.safePage() - 1) * this.pageSize;
    return this.customers().slice(start, start + this.pageSize);
  });

  onPageChange(p: number): void {
    this.page.set(p);
  }

  // ---------- Custom pagination helpers ----------
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.customers().length / this.pageSize));
  }

  get rangeFrom(): number {
    return this.customers().length ? (this.safePage() - 1) * this.pageSize + 1 : 0;
  }

  get rangeTo(): number {
    return Math.min(this.safePage() * this.pageSize, this.customers().length);
  }

  /** page numbers to show; 0 means an ellipsis (…) */
  get pageNumbers(): number[] {
    const last = this.totalPages;
    const cur = this.safePage();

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

  ngOnInit(): void {
    this.loadCustomers();
  }

  loadCustomers(): void {

    this.loading.set(true);
    this.error.set('');

    this.service.getAdminCustomers(this.searchText).subscribe({
      next: response => {
        this.loading.set(false);

        if (response?.success) {
          this.customers.set(response.data || []);
        } else {
          this.error.set(response?.message || 'Unable to load customers.');
        }
      },
      error: err => {
        this.loading.set(false);
        this.error.set(
          err.error?.message || 'Unable to retrieve customers.'
        );
      }
    });
  }

  searchCustomers(): void {
    this.page.set(1);
    this.loadCustomers();
  }

  viewCustomer(customerId: number): void {

    this.detailsLoading.set(true);
    this.error.set('');
    this.selectedCustomer.set(null);

    this.service.getAdminCustomerDetails(customerId).subscribe({
      next: response => {
        this.detailsLoading.set(false);

        if (response?.success) {
          this.selectedCustomer.set(response.data);
        } else {
          this.error.set(response?.message || 'Unable to load customer details.');
        }
      },
      error: err => {
        this.detailsLoading.set(false);
        this.error.set(
          err.error?.message || 'Unable to retrieve customer details.'
        );
      }
    });
  }

  closeDetails(): void {
    this.selectedCustomer.set(null);
  }

  updateStatus(customer: any): void {

    const newStatus = !customer.isActive;

    const confirmed = window.confirm(
      `Are you sure you want to ${newStatus ? 'activate' : 'deactivate'} ${customer.fullName}?`
    );

    if (!confirmed) {
      return;
    }

    this.statusUpdating.set(true);
    this.error.set('');
    this.success.set('');

    this.service.updateAdminCustomerStatus(
      customer.customerId,
      newStatus
    ).subscribe({
      next: response => {
        this.statusUpdating.set(false);

        if (response?.success) {
          this.success.set(response.message || 'Customer status updated.');

          this.customers.update(items =>
            items.map(item =>
              item.customerId === customer.customerId
                ? { ...item, isActive: newStatus }
                : item
            )
          );

          const selected = this.selectedCustomer();

          if (selected?.customerId === customer.customerId) {
            this.selectedCustomer.set({
              ...selected,
              isActive: newStatus
            });
          }
        } else {
          this.error.set(response?.message || 'Unable to update status.');
        }
      },
      error: err => {
        this.statusUpdating.set(false);
        this.error.set(
          err.error?.message || 'Unable to update customer status.'
        );
      }
    });
  }

  formatDate(value: string | null | undefined): string {
    if (!value) {
      return '—';
    }

    return new Date(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  get orderItems(): any[] {
    return this.selectedCustomer()?.orders || [];
  }

  get customerAddresses(): any[] {
    return this.selectedCustomer()?.addresses || [];
  }

  getImage(path: string): string {
    return this.service.getFullImageUrl(path);
  }
}