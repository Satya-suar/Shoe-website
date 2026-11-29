
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { CartService } from '../../Common-Service/cart.service';
import { ProfileService, UserProfile } from '../../Common-Service/profile.service';
import { CustomerAddressRequest } from '../../Common-Service/customer-address.service';
import { WishlistService } from '../../Common-Service/wishlist.service';
import { ToastService } from '../../Common-Service/toast.service';
import { AuthService } from '../../Common-Service/auth.service';

type View = 'home' | 'edit' | 'address';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent implements OnInit {
  user = inject(ProfileService);
  cart = inject(CartService);
  wishlist = inject(WishlistService);

  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  view = signal<View>('home');

  title = computed(() => {
    const titles: Record<View, string> = {
      home: 'My account',
      edit: 'Edit profile',
      address: 'Shipping address'
    };

    return titles[this.view()];
  });

  photoError = signal('');
  addressLoading = signal(false);
  addressSaving = signal(false);

  draft: UserProfile = { ...this.user.profile() };
  formError = '';

  editingAddressId: number | null = null;

  newAddress: CustomerAddressRequest = this.emptyAddress();

  addressError = '';

  tiles = [
    { label: 'My orders', icon: 'bi-box2', link: '/orders', params: {} },
    { label: 'Wishlist', icon: 'bi-heart', link: '/wishlist', params: {} },
    { label: 'Cart', icon: 'bi-bag', link: '/cart', params: {} },
    { label: 'Addresses', icon: 'bi-geo-alt', link: '/profile', params: { tab: 'address' } },
    { label: 'Settings', icon: 'bi-gear', link: '/settings', params: {} },
    { label: 'Help center', icon: 'bi-headset', link: '/help-center', params: {} }
  ];

  constructor() {
    this.route.queryParamMap.subscribe(params => {
      if (params.get('edit')) {
        this.draft = { ...this.user.profile() };
        this.formError = '';
        this.view.set('edit');
      } else if (params.get('tab') === 'address') {
        this.view.set('address');
        this.loadAddresses();
      } else {
        this.view.set('home');
      }
    });
  }

  ngOnInit(): void {
    this.loadAddresses();
  }

  private emptyAddress(): CustomerAddressRequest {
    return {
      fullName: this.user.profile().name || '',
      mobileNumber: this.user.profile().phone || '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: '',
      pincode: '',
      landmark: '',
      addressType: 'Home',
      isDefault: this.user.addresses().length === 0
    };
  }

  loadAddresses(): void {
    this.addressLoading.set(true);

    this.user.loadAddresses().subscribe({
      next: () => this.addressLoading.set(false),
      error: error => {
        console.error('Unable to load addresses:', error);
        this.addressLoading.set(false);
        this.showNotice('Unable to load saved addresses');
      }
    });
  }

  goBack(): void {
    if (this.view() !== 'home') {
      this.router.navigate(['/profile']);
    } else if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/']);
    }
  }

  // ---------- Photo ----------
  onPhotoPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.photoError.set('Choose an image file (JPG, PNG or WebP).');
      input.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.photoError.set('Choose an image smaller than 5 MB.');
      input.value = '';
      return;
    }

    this.photoError.set('');

    const reader = new FileReader();

    reader.onload = () => {
      this.user.update({
        ...this.user.profile(),
        image: reader.result as string
      });

      this.showNotice('Photo updated');
    };

    reader.readAsDataURL(file);
    input.value = '';
  }

  removePhoto(): void {
    this.user.update({
      ...this.user.profile(),
      image: ''
    });

    this.showNotice('Photo removed');
  }

  // ---------- Edit profile ----------
  saveProfile(): void {
    const name = this.draft.name.trim();
    const email = this.draft.email.trim();
    const phone = this.draft.phone.trim();

    if (!name) {
      this.formError = 'Enter your name.';
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.formError = 'Enter a valid email address.';
      return;
    }

    if (phone && !/^\d{10}$/.test(phone)) {
      this.formError = 'Enter a 10-digit phone number.';
      return;
    }

    this.user.update({
      ...this.user.profile(),
      name,
      email,
      phone
    });

    this.formError = '';
    this.router.navigate(['/profile']);
    this.showNotice('Profile updated on this device');
  }

  // ---------- Add / edit address ----------
  submitAddress(): void {
    const address = this.newAddress;

    if (
      !address.fullName.trim() ||
      !address.mobileNumber.trim() ||
      !address.addressLine1.trim() ||
      !address.city.trim() ||
      !address.state.trim()
    ) {
      this.addressError = 'Complete all required address fields.';
      return;
    }

    if (!/^\d{10}$/.test(address.mobileNumber.trim())) {
      this.addressError = 'Enter a valid 10-digit mobile number.';
      return;
    }

    if (!/^\d{6}$/.test(address.pincode.trim())) {
      this.addressError = 'Enter a valid 6-digit pincode.';
      return;
    }

    this.addressError = '';
    this.addressSaving.set(true);

    const request: CustomerAddressRequest = {
      ...address,
      fullName: address.fullName.trim(),
      mobileNumber: address.mobileNumber.trim(),
      addressLine1: address.addressLine1.trim(),
      addressLine2: address.addressLine2?.trim() || '',
      city: address.city.trim(),
      state: address.state.trim(),
      pincode: address.pincode.trim(),
      landmark: address.landmark?.trim() || ''
    };

    const editing = this.editingAddressId !== null;

const request$ = editing
  ? this.user.updateAddress(this.editingAddressId!, request)
  : this.user.addAddress(request);

request$.subscribe({
  next: () => {
    this.addressSaving.set(false);
    this.cancelAddressEdit();
    this.loadAddresses();
    this.showNotice(editing ? 'Address updated' : 'Address saved');
  },
    });
  }

  editAddress(address: any): void {
    this.editingAddressId = address.addressId;

    this.newAddress = {
      fullName: address.fullName || '',
      mobileNumber: address.mobileNumber || '',
      addressLine1: address.addressLine1 || '',
      addressLine2: address.addressLine2 || '',
      city: address.city || '',
      state: address.state || '',
      pincode: address.pincode || '',
      landmark: address.landmark || '',
      addressType: address.addressType || 'Home',
      isDefault: !!address.isDefault
    };

    this.addressError = '';
  }

  cancelAddressEdit(): void {
    this.editingAddressId = null;
    this.newAddress = this.emptyAddress();
    this.addressError = '';
  }

  removeAddress(id: number): void {
    if (!window.confirm('Are you sure you want to delete this address?')) {
      return;
    }

    this.user.removeAddress(id).subscribe({
      next: () => {
        this.loadAddresses();
        this.showNotice('Address removed');
      },
      error: error => {
        console.error('Address deletion failed:', error);
        this.showNotice('Unable to delete address');
      }
    });
  }

  setDefaultAddress(id: number): void {
    this.user.setDefaultAddress(id).subscribe({
      next: () => {
        this.loadAddresses();
        this.showNotice('Default address updated');
      },
      error: error => {
        console.error('Default address update failed:', error);
        this.showNotice('Unable to update default address');
      }
    });
  }

  // ---------- Logout ----------
  logout(): void {
    const ok = window.confirm('Log out of ShoeKart?');

    if (!ok) {
      return;
    }

    this.auth.logout();
    this.user.reset();
    this.router.navigate(['/']);
  }

  private showNotice(message: string): void {
    this.toast.show(message);
  }
}
