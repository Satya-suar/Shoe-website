import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MyServiceService } from '../../../Common-Service/my-service.service';

interface Product {
  productId: number;
  brandId: number;
  brandName: string;
  brandLogo: string;
  productName: string;
  size: string;
  color: string;
  price: number;
  productImage: string;
  isStock: boolean;
  isPopular: boolean;
}

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink
  ],
  templateUrl: './admin-products.component.html',
  styleUrl: './admin-products.component.css'
})
export class AdminProductsComponent implements OnInit {

  private service = inject(MyServiceService);

  // =====================================
  // PRODUCT DATA
  // =====================================

  products = signal<Product[]>([]);

  loading = signal(false);
  saving = signal(false);

  error = signal('');
  success = signal('');

  searchText = '';
  selectedBrand = '';

  // =====================================
  // PAGINATION (10 products per page)
  // =====================================

  page = 1;
  readonly pageSize = 10;

  // =====================================
  // EDIT PRODUCT
  // =====================================

  showEditModal = signal(false);

  selectedProduct: Product | null = null;

  editForm = {
    productName: '',
    size: '',
    color: '',
    price: 0
  };

  selectedImage: File | null = null;
  imagePreview = '';

  // =====================================
  // INITIALIZATION
  // =====================================

  ngOnInit(): void {
    this.loadProducts();
  }

  // =====================================
  // GET ALL PRODUCTS
  // =====================================

  loadProducts(): void {

    this.loading.set(true);
    this.error.set('');

    this.service.getAllProducts().subscribe({

      next: (response: any) => {

        this.loading.set(false);

        if (response?.success) {

          this.products.set(response.data || []);

        } else {

          this.error.set(
            response?.message || 'Unable to load products.'
          );

        }
      },

      error: (err: any) => {

        this.loading.set(false);

        this.error.set(
          err.error?.message ||
          'Unable to connect to the product API.'
        );

      }

    });
  }

  // =====================================
  // FILTER PRODUCTS
  // =====================================

  get filteredProducts(): Product[] {

    const search = this.searchText.trim().toLowerCase();

    return this.products().filter(product => {

      const matchesSearch =
        !search ||
        product.productName?.toLowerCase().includes(search) ||
        product.brandName?.toLowerCase().includes(search) ||
        product.color?.toLowerCase().includes(search) ||
        String(product.productId).includes(search);

      const matchesBrand =
        !this.selectedBrand ||
        String(product.brandId) === this.selectedBrand;

      return matchesSearch && matchesBrand;

    });
  }

  /** current page, clamped so it is always valid after filter/refresh */
  get safePage(): number {
    const last = Math.max(1, Math.ceil(this.filteredProducts.length / this.pageSize));
    return Math.min(this.page, last);
  }

  /** the 10 products shown on the current page */
  get pagedProducts(): Product[] {
    const start = (this.safePage - 1) * this.pageSize;
    return this.filteredProducts.slice(start, start + this.pageSize);
  }

  onPageChange(p: number): void {
    this.page = p;
  }

  // ---------- Custom pagination helpers ----------
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredProducts.length / this.pageSize));
  }

  get rangeFrom(): number {
    return this.filteredProducts.length ? (this.safePage - 1) * this.pageSize + 1 : 0;
  }

  get rangeTo(): number {
    return Math.min(this.safePage * this.pageSize, this.filteredProducts.length);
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

  onFilterChange(): void {
    this.page = 1;
  }

  // =====================================
  // UNIQUE BRAND LIST
  // =====================================

  get brandList(): { brandId: number; brandName: string }[] {

    const uniqueBrands = new Map<
      number,
      { brandId: number; brandName: string }
    >();

    this.products().forEach(product => {

      if (!uniqueBrands.has(product.brandId)) {

        uniqueBrands.set(product.brandId, {
          brandId: product.brandId,
          brandName: product.brandName
        });

      }

    });

    return Array.from(uniqueBrands.values());
  }

  // =====================================
  // COUNTS
  // =====================================

  get totalProducts(): number {
    return this.products().length;
  }

  get inStockProducts(): number {
    return this.products().filter(x => x.isStock).length;
  }

  get outOfStockProducts(): number {
    return this.products().filter(x => !x.isStock).length;
  }

  get popularProducts(): number {
    return this.products().filter(x => x.isPopular).length;
  }

  // =====================================
  // IMAGE URL
  // =====================================

  getImage(path: string | null | undefined): string {
    return this.service.getFullImageUrl(path);
  }

  // =====================================
  // OPEN EDIT MODAL
  // =====================================

  openEditModal(product: Product): void {

    this.selectedProduct = product;

    this.editForm = {
      productName: product.productName || '',
      size: product.size || '',
      color: product.color || '',
      price: Number(product.price) || 0
    };

    this.selectedImage = null;
    this.imagePreview = this.getImage(product.productImage);

    this.error.set('');
    this.success.set('');

    this.showEditModal.set(true);
  }

  // =====================================
  // CLOSE EDIT MODAL
  // =====================================

  closeEditModal(): void {

    this.showEditModal.set(false);

    this.selectedProduct = null;
    this.selectedImage = null;
    this.imagePreview = '';

    this.editForm = {
      productName: '',
      size: '',
      color: '',
      price: 0
    };

  }

  // =====================================
  // SELECT NEW PRODUCT IMAGE
  // =====================================

  onImageSelected(event: Event): void {

    const input = event.target as HTMLInputElement;

    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {

      this.error.set(
        'Only JPG, JPEG, PNG and WEBP images are allowed.'
      );

      input.value = '';
      return;
    }

    this.error.set('');

    this.selectedImage = file;

    const reader = new FileReader();

    reader.onload = () => {
      this.imagePreview = reader.result as string;
    };

    reader.readAsDataURL(file);

  }

  // =====================================
  // UPDATE PRODUCT
  // =====================================

  updateProduct(): void {

    this.error.set('');
    this.success.set('');

    if (!this.selectedProduct) {
      return;
    }

    if (!this.editForm.productName.trim()) {
      this.error.set('Product name is required.');
      return;
    }

    if (!this.editForm.size.trim()) {
      this.error.set('Product size is required.');
      return;
    }

    if (!this.editForm.color.trim()) {
      this.error.set('Product color is required.');
      return;
    }

    if (
      !this.editForm.price ||
      Number(this.editForm.price) <= 0
    ) {
      this.error.set('Enter a valid product price.');
      return;
    }

    const formData = new FormData();

    formData.append(
      'ProductName',
      this.editForm.productName.trim()
    );

    formData.append(
      'Size',
      this.editForm.size.trim()
    );

    formData.append(
      'Color',
      this.editForm.color.trim()
    );

    formData.append(
      'Price',
      String(this.editForm.price)
    );

    if (this.selectedImage) {
      formData.append(
        'ProductImage',
        this.selectedImage
      );
    }

    this.saving.set(true);

    this.service.updateProduct(
      this.selectedProduct.productId,
      formData
    ).subscribe({

      next: (response: any) => {

        this.saving.set(false);

        if (response?.success) {

          this.success.set(
            response.message || 'Product updated successfully.'
          );

          this.closeEditModal();

          this.loadProducts();

        } else {

          this.error.set(
            response?.message || 'Unable to update product.'
          );

        }

      },

      error: (err: any) => {

        this.saving.set(false);

        this.error.set(
          err.error?.message ||
          'Unable to update product. Please try again.'
        );

      }

    });

  }

  // =====================================
  // CLEAR FILTERS
  // =====================================

  clearFilters(): void {

    this.searchText = '';
    this.selectedBrand = '';
    this.page = 1;

  }

  // =====================================
  // TRACK BY
  // =====================================

  trackByProduct(index: number, product: Product): number {
    return product.productId;
  }

}