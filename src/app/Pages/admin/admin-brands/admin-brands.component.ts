import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {RouterLink} from '@angular/router';
import { MyServiceService } from '../../../Common-Service/my-service.service';

@Component({
  selector: 'app-admin-brands',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-brands.component.html',
  styleUrl: './admin-brands.component.css'
})
export class AdminBrandsComponent implements OnInit {

  private service = inject(MyServiceService);

  brands = signal<any[]>([]);
  brandName = '';
  brandLogo: File | null = null;
  previewImage = '';

  searchText = '';
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  success = signal('');

  // ---------- Pagination (12 brands per page) ----------
  page = 1;
  readonly pageSize = 12;

  ngOnInit(): void {
    this.loadBrands();
  }

  loadBrands(): void {
    this.loading.set(true);
    this.error.set('');

    this.service.getBrands().subscribe({
      next: response => {
        this.loading.set(false);

        if (response?.success) {
          this.brands.set(response.data || []);
        } else {
          this.error.set(response?.message || 'Unable to load brands.');
        }
      },
      error: err => {
        this.loading.set(false);
        this.error.set(err.error?.message || 'Unable to load brands.');
      }
    });
  }

  get filteredBrands(): any[] {
    const search = this.searchText.trim().toLowerCase();

    if (!search) {
      return this.brands();
    }

    return this.brands().filter(brand =>
      brand.brandName?.toLowerCase().includes(search)
    );
  }

  /** current page, clamped so it is always valid after search/refresh */
  get safePage(): number {
    const last = Math.max(1, Math.ceil(this.filteredBrands.length / this.pageSize));
    return Math.min(this.page, last);
  }

  /** the 12 brands shown on the current page */
  get pagedBrands(): any[] {
    const start = (this.safePage - 1) * this.pageSize;
    return this.filteredBrands.slice(start, start + this.pageSize);
  }

  onPageChange(p: number): void {
    this.page = p;
  }

  // ---------- Custom pagination helpers ----------
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredBrands.length / this.pageSize));
  }

  get rangeFrom(): number {
    return this.filteredBrands.length ? (this.safePage - 1) * this.pageSize + 1 : 0;
  }

  get rangeTo(): number {
    return Math.min(this.safePage * this.pageSize, this.filteredBrands.length);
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

  onSearchChange(): void {
    this.page = 1;
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowed.includes(file.type)) {
      this.error.set('Select a JPG, PNG or WEBP image.');
      input.value = '';
      return;
    }

    this.error.set('');
    this.brandLogo = file;

    const reader = new FileReader();

    reader.onload = () => {
      this.previewImage = reader.result as string;
    };

    reader.readAsDataURL(file);
  }

  addBrand(): void {

    this.error.set('');
    this.success.set('');

    if (!this.brandName.trim()) {
      this.error.set('Please enter a brand name.');
      return;
    }

    if (!this.brandLogo) {
      this.error.set('Please select a brand logo.');
      return;
    }

    const formData = new FormData();
    formData.append('BrandName', this.brandName.trim());
    formData.append('BrandLogo', this.brandLogo);

    this.saving.set(true);

    this.service.addBrand(formData).subscribe({
      next: response => {
        this.saving.set(false);

        if (response?.success) {
          this.success.set(response.message || 'Brand added successfully.');
          this.brandName = '';
          this.brandLogo = null;
          this.previewImage = '';
          this.loadBrands();
        } else {
          this.error.set(response?.message || 'Unable to add brand.');
        }
      },
      error: err => {
        this.saving.set(false);
        this.error.set(err.error?.message || 'Unable to add brand.');
      }
    });
  }

  getImage(path: string): string {
    return this.service.getFullImageUrl(path);
  }
}