
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MyServiceService } from '../../../Common-Service/my-service.service';

@Component({
  selector: 'app-admin-brands',
  standalone: true,
  imports: [CommonModule, FormsModule],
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
