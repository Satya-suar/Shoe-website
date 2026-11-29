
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

  }

  // =====================================
  // TRACK BY
  // =====================================

  trackByProduct(index: number, product: Product): number {
    return product.productId;
  }

}
