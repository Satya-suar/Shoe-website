import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import Swal from 'sweetalert2';
import { MyServiceService } from '../../Common-Service/my-service.service';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_EXTRA_IMAGES = 3;              // extra images shown under the main image

/** Rejects values that are only spaces (Validators.required lets "   " through). */
function notBlank(control: AbstractControl): ValidationErrors | null {
  const v = control.value;
  return typeof v === 'string' && v.length > 0 && v.trim().length === 0
    ? { blank: true }
    : null;
}

@Component({
  selector: 'app-add-product',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe],
  templateUrl: './add-product.component.html',
  styleUrl: './add-product.component.css'
})
export class AddProductComponent implements OnInit {

  private fb = inject(FormBuilder);
  private myService = inject(MyServiceService);
  private router = inject(Router);

  private readonly defaults = {
    brandId: '',
    productName: '',
    size: '',
    color: '',
    price: '',
    productDescription: '',
    isStock: true,
    isPopular: false,
    isActive: true
  };

  readonly productForm = this.fb.group({
    brandId: ['', Validators.required],
    productName: ['', [Validators.required, notBlank, Validators.minLength(3)]],
    size: ['' as string | number, [Validators.required, Validators.min(1)]],
    color: ['', [Validators.required, notBlank]],
    price: ['' as string | number, [Validators.required, Validators.min(100)]],
    productDescription: ['', [Validators.required, notBlank]],
    isStock: [true],
    isPopular: [false],
    isActive: [true]
  });

  // Brands
  brands: any[] = [];
  brandsLoading = false;
  brandsError = false;

  // Image
  selectedFile: File | null = null;
  imagePreview: string | null = null;
  imageError = '';
  dragging = false;

  // Extra images (up to 3). Shown as small boxes under the big image on the product page.
  readonly maxExtra = MAX_EXTRA_IMAGES;
  extras: { file: File; preview: string | null }[] = [];
  extraError = '';
  extraDragging = false;

  // Submit state (prevents double submits)
  submitting = false;

  ngOnInit(): void {
    this.getBrands();
  }

  // ---------- Brands ----------
  getBrands(): void {
    this.brandsLoading = true;
    this.brandsError = false;

    this.myService.getBrands().subscribe({
      next: (res: any) => {
        this.brands = res?.data || [];
        this.brandsLoading = false;
      },
      error: (err) => {
        console.error(err);
        this.brandsError = true;
        this.brandsLoading = false;
      }
    });
  }

  get selectedBrandName(): string {
    const id = String(this.productForm.value.brandId ?? '');
    return this.brands.find(b => String(b.brandId) === id)?.brandName ?? '';
  }

  // ---------- Validation helpers (used by the template) ----------
  show(name: string): boolean {
    const c = this.productForm.get(name);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  err(name: string, code: string): boolean {
    return !!this.productForm.get(name)?.hasError(code);
  }

  get descLength(): number {
    return String(this.productForm.value.productDescription ?? '').length;
  }

  // ---------- Image ----------
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    // reset so choosing the same file again still fires (change)
    input.value = '';

    if (file) {
      this.setFile(file);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.setFile(file);
    }
  }

  private setFile(file: File): void {
    if (!file.type.startsWith('image/')) {
      this.imageError = 'Please choose an image file (PNG, JPG or WEBP).';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      this.imageError = 'Image is too large. Maximum size is 5 MB.';
      return;
    }

    this.selectedFile = file;
    this.imageError = '';

    const reader = new FileReader();
    reader.onload = () => (this.imagePreview = reader.result as string);
    reader.readAsDataURL(file);
  }

  removeImage(): void {
    this.selectedFile = null;
    this.imagePreview = null;
  }

  // ---------- Extra images ----------
  /** Placeholder boxes still free (0, 1, 2 ...). */
  get emptySlots(): number[] {
    return Array.from({ length: Math.max(0, this.maxExtra - this.extras.length) }, (_, i) => i);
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

    for (const file of files) {
      if (this.extras.length >= this.maxExtra) {
        this.extraError = `You can add up to ${this.maxExtra} extra images.`;
        break;
      }

      if (!file.type.startsWith('image/')) {
        this.extraError = 'Only image files are allowed.';
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        this.extraError = `"${file.name}" is larger than 5 MB.`;
        continue;
      }

      const same = (f: File) => f.name === file.name && f.size === file.size;
      if (this.extras.some(e => same(e.file)) || (this.selectedFile && same(this.selectedFile))) {
        this.extraError = `"${file.name}" is already added.`;
        continue;
      }

      const item: { file: File; preview: string | null } = { file, preview: null };
      this.extras.push(item);

      const reader = new FileReader();
      reader.onload = () => (item.preview = reader.result as string);
      reader.readAsDataURL(file);
    }
  }

  removeExtra(index: number): void {
    this.extras.splice(index, 1);
    this.extraError = '';
  }

  get fileSize(): string {
    const bytes = this.selectedFile?.size ?? 0;
    return bytes >= 1024 * 1024
      ? (bytes / (1024 * 1024)).toFixed(1) + ' MB'
      : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  // ---------- Submit ----------
  onSubmit(): void {
    if (this.submitting) {
      return;
    }

    if (!this.selectedFile) {
      this.imageError = 'Please upload a product image.';
    }

    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }

    if (!this.selectedFile) {
      return;
    }

    const v = this.productForm.getRawValue();
    const formData = new FormData();

    formData.append('BrandId', String(v.brandId));
    formData.append('ProductName', String(v.productName).trim());
    formData.append('Size', String(v.size));
    formData.append('Color', String(v.color).trim());
    formData.append('Price', String(v.price));
    formData.append('ProductDescription', String(v.productDescription).trim());
    formData.append('IsStock', String(!!v.isStock));
    formData.append('IsPopular', String(!!v.isPopular));
    formData.append('IsActive', String(!!v.isActive));
    formData.append('ProductImage', this.selectedFile);

    // Extra images: sent as a repeated "AdditionalImages" field (List<IFormFile> in .NET)
    for (const extra of this.extras) {
      formData.append('AdditionalImages', extra.file);
    }

    this.submitting = true;

    this.myService.addProduct(formData).subscribe({
      next: (res: any) => {
        this.submitting = false;
        this.resetForm();

        Swal.fire({
          icon: 'success',
          title: 'Product added!',
          text: res?.message || 'Your product has been added successfully.',
          showCancelButton: true,
          confirmButtonText: 'Add another',
          cancelButtonText: 'Manage products',
          confirmButtonColor: '#e10b1f',
          cancelButtonColor: '#0a0a0c'
        }).then(result => {
          if (result.dismiss === Swal.DismissReason.cancel) {
            this.router.navigate(['/admin/products']);
          }
        });
      },
      error: (err) => {
        this.submitting = false;

        Swal.fire({
          icon: 'error',
          title: 'Product failed',
          text: err?.error?.message || 'Something went wrong. Please try again.',
          confirmButtonColor: '#e10b1f'
        });
      }
    });
  }

  private resetForm(): void {
    this.productForm.reset(this.defaults);
    this.selectedFile = null;
    this.imagePreview = null;
    this.imageError = '';
    this.extras = [];
    this.extraError = '';
  }

  private focusFirstInvalid(): void {
    (document.querySelector('form .ng-invalid[formControlName]') as HTMLElement | null)?.focus();
  }
}