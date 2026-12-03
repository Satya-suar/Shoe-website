import { Component, inject } from '@angular/core';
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

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

/** Rejects values that are only spaces (Validators.required lets "   " through). */
function notBlank(control: AbstractControl): ValidationErrors | null {
  const v = control.value;
  return typeof v === 'string' && v.length > 0 && v.trim().length === 0
    ? { blank: true }
    : null;
}

@Component({
  selector: 'app-add-brand',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './add-brand.component.html',
  styleUrl: './add-brand.component.css'
})
export class AddBrandComponent {

  private fb = inject(FormBuilder);
  private myService = inject(MyServiceService);
  private router = inject(Router);

  readonly brandForm = this.fb.group({
    brandName: [
      '',
      [Validators.required, notBlank, Validators.minLength(2), Validators.maxLength(50)]
    ]
  });

  selectedFile: File | null = null;
  imagePreview: string | null = null;
  logoError = '';
  dragging = false;
  submitting = false;

  get brandName() {
    return this.brandForm.controls.brandName;
  }

  get showNameError(): boolean {
    return this.brandName.invalid && (this.brandName.touched || this.brandName.dirty);
  }

  get nameLength(): number {
    return (this.brandName.value ?? '').length;
  }

  get fileSize(): string {
    const bytes = this.selectedFile?.size ?? 0;
    return bytes >= 1024 * 1024
      ? (bytes / (1024 * 1024)).toFixed(1) + ' MB'
      : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  // ---------- Logo ----------
  onFileSelect(event: Event): void {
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
      this.logoError = 'Please choose an image file (PNG, JPG, WEBP or SVG).';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      this.logoError = 'Logo is too large. Maximum size is 2 MB.';
      return;
    }

    this.selectedFile = file;
    this.logoError = '';

    const reader = new FileReader();
    reader.onload = () => (this.imagePreview = reader.result as string);
    reader.readAsDataURL(file);
  }

  removeLogo(): void {
    this.selectedFile = null;
    this.imagePreview = null;
  }

  // ---------- Submit ----------
  onSubmit(): void {
    if (this.submitting) {
      return;
    }

    if (!this.selectedFile) {
      this.logoError = 'Please upload a brand logo.';
    }

    if (this.brandForm.invalid) {
      this.brandForm.markAllAsTouched();
      document.getElementById('brand-name')?.focus();
      return;
    }

    if (!this.selectedFile) {
      return;
    }

    const formData = new FormData();
    formData.append('BrandName', String(this.brandName.value).trim());
    formData.append('BrandLogo', this.selectedFile);

    this.submitting = true;

    this.myService.addBrand(formData).subscribe({
      next: (res: any) => {
        this.submitting = false;

        this.brandForm.reset({ brandName: '' });
        this.selectedFile = null;
        this.imagePreview = null;
        this.logoError = '';

        Swal.fire({
          icon: 'success',
          title: 'Brand added!',
          text: res?.message || 'Your brand has been added successfully.',
          showCancelButton: true,
          confirmButtonText: 'Add another',
          cancelButtonText: 'Manage brands',
          confirmButtonColor: '#e10b1f',
          cancelButtonColor: '#0a0a0c'
        }).then(result => {
          if (result.dismiss === Swal.DismissReason.cancel) {
            this.router.navigate(['/admin/brands']);
          }
        });
      },
      error: (err) => {
        this.submitting = false;

        Swal.fire({
          icon: 'error',
          title: 'Brand failed',
          text: err?.error?.message || 'Something went wrong. Please try again.',
          confirmButtonColor: '#e10b1f'
        });
      }
    });
  }
}