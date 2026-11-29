
import {
  Component,
  OnInit,
  OnDestroy,
  computed,
  inject,
  signal
} from '@angular/core';

import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ActivatedRoute,
  Router,
  RouterLink
} from '@angular/router';
import { Subscription } from 'rxjs';

import { CartService } from '../../Common-Service/cart.service';
import {
  ProfileService,
  UserProfile
} from '../../Common-Service/profile.service';
import {
  CustomerAddress,
  CustomerAddressRequest
} from '../../Common-Service/customer-address.service';
import { WishlistService } from '../../Common-Service/wishlist.service';
import { ToastService } from '../../Common-Service/toast.service';
import { AuthService } from '../../Common-Service/auth.service';

type View = 'home' | 'edit' | 'address';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent implements OnInit, OnDestroy {

  user = inject(ProfileService);
  cart = inject(CartService);
  wishlist = inject(WishlistService);

  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  private routeSubscription?: Subscription;

  // ==========================================
  // PAGE STATE
  // ==========================================

  view = signal<View>('home');

  title = computed(() => {
    const titles: Record<View, string> = {
      home: 'My account',
      edit: 'Edit profile',
      address: 'Shipping address'
    };

    return titles[this.view()];
  });

  // ==========================================
  // LOADING STATES
  // ==========================================

  profileLoading = signal(false);
  profileSaving = signal(false);
  photoUploading = signal(false);
  photoError = signal('');

  addressLoading = signal(false);
  addressSaving = signal(false);

  // ==========================================
  // PROFILE FORM
  // ==========================================

  draft: UserProfile = { ...this.user.profile() };
  formError = '';

  // ==========================================
  // ADDRESS FORM
  // ==========================================

  editingAddressId: number | null = null;
  newAddress: CustomerAddressRequest = this.emptyAddress();
  addressError = '';

  // ==========================================
  // QUICK LINKS
  // ==========================================

  tiles = [
    { label: 'My orders', icon: 'bi-box2', link: '/orders', params: {} },
    { label: 'Wishlist', icon: 'bi-heart', link: '/wishlist', params: {} },
    { label: 'Cart', icon: 'bi-bag', link: '/cart', params: {} },
    { label: 'Addresses', icon: 'bi-geo-alt', link: '/profile', params: { tab: 'address' } },
    { label: 'Settings', icon: 'bi-gear', link: '/settings', params: {} },
    { label: 'Help center', icon: 'bi-headset', link: '/help-center', params: {} }
  ];

  // ==========================================
  // CONSTRUCTOR
  // ==========================================

  constructor() {
    this.routeSubscription = this.route.queryParamMap.subscribe(params => {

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
    this.loadProfile();
    this.loadAddresses();
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
  }

  // ==========================================
  // LOAD PROFILE
  // ==========================================

  loadProfile(): void {
    this.profileLoading.set(true);

    this.user.loadProfile().subscribe({
      next: profile => {
        this.profileLoading.set(false);
        this.draft = { ...profile };
      },
      error: error => {
        console.error('Profile loading failed:', error);
        this.profileLoading.set(false);

        this.showNotice(
          error?.error?.message || 'Unable to load your profile.'
        );
      }
    });
  }

  // ==========================================
  // EMPTY ADDRESS
  // ==========================================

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

  // ==========================================
  // LOAD ADDRESSES
  // ==========================================

  loadAddresses(): void {
    this.addressLoading.set(true);

    this.user.loadAddresses().subscribe({
      next: () => {
        this.addressLoading.set(false);
      },
      error: error => {
        console.error('Address loading failed:', error);
        this.addressLoading.set(false);
        this.showNotice(
          error?.error?.message || 'Unable to load saved addresses.'
        );
      }
    });
  }

  // ==========================================
  // BACK
  // ==========================================

  goBack(): void {
    if (this.view() !== 'home') {
      this.router.navigate(['/profile']);
    } else if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/']);
    }
  }

  // ==========================================
  // UPLOAD / CHANGE PROFILE PHOTO
  // ==========================================

  onPhotoPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.photoError.set('');

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type.toLowerCase())) {
      this.photoError.set('Choose a JPG, PNG or WebP image.');
      input.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.photoError.set('Choose an image smaller than 5 MB.');
      input.value = '';
      return;
    }

    this.photoUploading.set(true);

    this.user.uploadProfileImage(file).subscribe({
      next: profile => {
        this.photoUploading.set(false);
        this.photoError.set('');
        this.draft = { ...profile };

        this.showNotice('Profile photo uploaded successfully.');
        input.value = '';
      },
      error: error => {
        console.error('Photo upload failed:', error);
        this.photoUploading.set(false);

        this.photoError.set(
          error?.error?.message ||
          'Unable to upload your photo. Please try again.'
        );

        input.value = '';
      }
    });
  }

  // ==========================================
  // REMOVE PROFILE PHOTO
  // ==========================================

  removePhoto(): void {
    if (!this.user.profile().image || this.photoUploading()) {
      return;
    }

    if (!window.confirm('Are you sure you want to remove your profile photo?')) {
      return;
    }

    this.photoError.set('');
    this.photoUploading.set(true);

    this.user.removeProfileImage().subscribe({
      next: profile => {
        this.photoUploading.set(false);
        this.draft = { ...profile };
        this.showNotice('Profile photo removed successfully.');
      },
      error: error => {
        console.error('Photo removal failed:', error);
        this.photoUploading.set(false);

        this.photoError.set(
          error?.error?.message ||
          'Unable to remove your profile photo.'
        );
      }
    });
  }

  // ==========================================
  // SAVE PROFILE
  // ==========================================

  saveProfile(): void {
    const name = this.draft.name.trim();
    const email = this.draft.email.trim();
    const phone = this.draft.phone.trim();

    if (!name) {
      this.formError = 'Enter your name.';
      return;
    }

    if (!email) {
      this.formError = 'Enter your email address.';
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.formError = 'Enter a valid email address.';
      return;
    }

    if (phone && !/^\d{10}$/.test(phone)) {
      this.formError = 'Enter a valid 10-digit phone number.';
      return;
    }

    const request: UserProfile = {
      ...this.user.profile(),
      name,
      email,
      phone
    };

    this.formError = '';
    this.profileSaving.set(true);

    this.user.updateProfile(request).subscribe({
      next: profile => {
        this.profileSaving.set(false);
        this.draft = { ...profile };

        this.router.navigate(['/profile']);
        this.showNotice('Profile updated successfully.');
      },
      error: error => {
        console.error('Profile update failed:', error);
        this.profileSaving.set(false);

        this.formError =
          error?.error?.message ||
          'Unable to update your profile. Please try again.';
      }
    });
  }

  // ==========================================
  // ADD / UPDATE ADDRESS
  // ==========================================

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

        this.showNotice(
          editing
            ? 'Address updated successfully.'
            : 'Address saved successfully.'
        );
      },
      error: error => {
        console.error('Address saving failed:', error);
        this.addressSaving.set(false);

        this.addressError =
          error?.error?.message ||
          'Unable to save address. Please try again.';
      }
    });
  }

  // ==========================================
  // EDIT ADDRESS
  // ==========================================

  editAddress(address: CustomerAddress): void {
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

  // ==========================================
  // DELETE ADDRESS
  // ==========================================

  removeAddress(id: number): void {
    if (!window.confirm('Are you sure you want to delete this address?')) {
      return;
    }

    this.user.removeAddress(id).subscribe({
      next: () => {
        this.loadAddresses();
        this.showNotice('Address removed successfully.');
      },
      error: error => {
        console.error('Address deletion failed:', error);
        this.showNotice(
          error?.error?.message || 'Unable to delete address.'
        );
      }
    });
  }

  // ==========================================
  // SET DEFAULT ADDRESS
  // ==========================================

  setDefaultAddress(id: number): void {
    this.user.setDefaultAddress(id).subscribe({
      next: () => {
        this.loadAddresses();
        this.showNotice('Default address updated successfully.');
      },
      error: error => {
        console.error('Default address update failed:', error);
        this.showNotice(
          error?.error?.message || 'Unable to update default address.'
        );
      }
    });
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  logout(): void {
    if (!window.confirm('Log out of LuxeKart?')) {
      return;
    }

    this.auth.logout();
    this.user.reset();
    this.router.navigate(['/']);
  }

  // ==========================================
  // TOAST
  // ==========================================

  private showNotice(message: string): void {
    this.toast.show(message);
  }
}
