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

/** One extra image in the edit form: either already saved (name) or newly picked (file). */
interface ExtraImage {
  name?: string;   // saved on the server
  file?: File;     // newly selected
  url: string;     // what the <img> shows
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_EXTRA_IMAGES = 3;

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

  // ----- extra images (up to 3) -----
  readonly maxExtra = MAX_EXTRA_IMAGES;
  editExtras: ExtraImage[] = [];
  extrasLoading = signal(false);
  /** false when the current extra images could not be loaded (they are then left unchanged) */
  extrasKnown = signal(true);
  extraError = '';
  extraDragging = false;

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

    this.editExtras = [];
    this.extraError = '';
    this.extraDragging = false;

    this.error.set('');
    this.success.set('');

    this.showEditModal.set(true);

    this.loadExtras();
  }

  // =====================================
  // CLOSE EDIT MODAL
  // =====================================

  closeEditModal(): void {

    this.showEditModal.set(false);

    this.selectedProduct = null;
    this.selectedImage = null;
    this.imagePreview = '';

    this.editExtras = [];
    this.extraError = '';
    this.extraDragging = false;
    this.extrasLoading.set(false);
    this.extrasKnown.set(true);

    this.editForm = {
      productName: '',
      size: '',
      color: '',
      price: 0
    };

  }

  // =====================================
  // SELECT NEW MAIN PRODUCT IMAGE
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

    if (file.size > MAX_IMAGE_BYTES) {

      this.error.set('Image is too large. Maximum size is 5 MB.');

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
  // EXTRA IMAGES (up to 3)
  // =====================================

  /** Reads extra image names from the API response (same names the product page uses). */
  private extraNames(p: any): string[] {
    const raw =
      p?.productImages ??
      p?.additionalImages ??
      p?.galleryImages ??
      p?.images ??
      [];

    if (!Array.isArray(raw)) return [];

    const main = this.selectedProduct?.productImage;

    return raw
      .map((x: any) =>
        typeof x === 'string'
          ? x
          : x?.imageName ?? x?.productImage ?? x?.image ?? x?.imagePath ?? x?.imageUrl ?? ''
      )
      .filter((x: any) => typeof x === 'string' && x.trim().length > 0 && x !== main);
  }

  /** Loads the images this product already has, so they can be kept, removed or added to. */
  loadExtras(): void {

    const product = this.selectedProduct;
    if (!product) return;

    const id = product.productId;

    this.extrasLoading.set(true);
    this.extrasKnown.set(true);

    this.service.getProductDetails(id).subscribe({

      next: (res: any) => {

        // the modal was closed or changed while loading
        if (this.selectedProduct?.productId !== id) return;

        const details = res?.data ?? res;

        this.editExtras = [...new Set(this.extraNames(details))]
          .slice(0, this.maxExtra)
          .map(name => ({ name, url: this.getImage(name) }));

        this.extrasLoading.set(false);
      },

      error: () => {

        if (this.selectedProduct?.productId !== id) return;

        // unknown current images -> they are left unchanged on save
        this.extrasKnown.set(false);
        this.extrasLoading.set(false);
      }

    });
  }

  /** Free boxes still available (0, 1, 2 ...). */
  get emptySlots(): number[] {
    return Array.from({ length: Math.max(0, this.maxExtra - this.editExtras.length) }, (_, i) => i);
  }

  get newExtraCount(): number {
    return this.editExtras.filter(e => !!e.file).length;
  }

  onExtraSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);

    // reset so choosing the same file again still fires (change)
    input.value = '';

    this.addExtraFiles(files);
  }

  onExtraDragOver(event: DragEvent): void {
    event.preventDefault();
    this.extraDragging = true;
  }

  onExtraDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.extraDragging = false;
  }

  onExtraDrop(event: DragEvent): void {
    event.preventDefault();
    this.extraDragging = false;
    this.addExtraFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  private addExtraFiles(files: File[]): void {

    this.extraError = '';

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    for (const file of files) {

      if (this.editExtras.length >= this.maxExtra) {
        this.extraError = `A product can have up to ${this.maxExtra} extra images.`;
        break;
      }

      if (!allowedTypes.includes(file.type)) {
        this.extraError = 'Only JPG, JPEG, PNG and WEBP images are allowed.';
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        this.extraError = `"${file.name}" is larger than 5 MB.`;
        continue;
      }

      const same = (f?: File | null) => !!f && f.name === file.name && f.size === file.size;

      if (this.editExtras.some(e => same(e.file)) || same(this.selectedImage)) {
        this.extraError = `"${file.name}" is already added.`;
        continue;
      }

      const item: ExtraImage = { file, url: '' };
      this.editExtras.push(item);

      const reader = new FileReader();
      reader.onload = () => (item.url = reader.result as string);
      reader.readAsDataURL(file);
    }
  }

  removeExtra(index: number): void {
    this.editExtras.splice(index, 1);
    this.extraError = '';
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

    if (this.extrasLoading()) {
      this.error.set('Please wait until the product images finish loading.');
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

    // Extra images. Only sent when the current list was loaded, otherwise the
    // existing extra images are left untouched on the server.
    //   ReplaceAdditionalImages = true  -> the server should make the extra images match this request
    //   KeepAdditionalImages    = saved file names that stay (repeated field)
    //   AdditionalImages        = newly uploaded files (repeated field)
    if (this.extrasKnown()) {

      formData.append('ReplaceAdditionalImages', 'true');

      for (const extra of this.editExtras) {
        if (extra.file) {
          formData.append('AdditionalImages', extra.file);
        } else if (extra.name) {
          formData.append('KeepAdditionalImages', extra.name);
        }
      }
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