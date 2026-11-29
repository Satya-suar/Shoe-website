
import {
  Injectable,
  computed,
  inject,
  signal
} from '@angular/core';

import { HttpClient } from '@angular/common/http';

import {
  Observable,
  map,
  tap
} from 'rxjs';

import { readStorage, writeStorage } from './storage';

import {
  CustomerAddress,
  CustomerAddressRequest,
  CustomerAddressService
} from './customer-address.service';

import { environment } from '../../environments/environment';

// ==========================================
// PROFILE MODEL
// ==========================================

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  image: string;
}

export type Address = CustomerAddress;

// ==========================================
// DEFAULT PROFILE
// ==========================================

const DEFAULT_PROFILE: UserProfile = {
  name: 'Guest User',
  email: '',
  phone: '',
  image: ''
};

@Injectable({
  providedIn: 'root'
})
export class ProfileService {

  private readonly PROFILE_KEY = 'shoekart_profile';

  private readonly http = inject(HttpClient);
  private readonly addressApi = inject(CustomerAddressService);

  /*
   * Expected environment.apiUrl:
   *
   * https://shoewebsite-api.runasp.net/api/ShoeWebsite
   *
   * CustomerController:
   *
   * https://shoewebsite-api.runasp.net/api/Customer
   */

  private readonly apiRoot = environment.apiUrl
    .replace(/\/ShoeWebsite\/?$/i, '')
    .replace(/\/+$/, '');

  /*
   * Example:
   * https://shoewebsite-api.runasp.net/api
   * becomes:
   * https://shoewebsite-api.runasp.net
   */

  private readonly websiteRoot = this.apiRoot.replace(/\/api$/i, '');

  // ==========================================
  // PROFILE SIGNALS
  // ==========================================

  readonly profile = signal<UserProfile>({
    ...DEFAULT_PROFILE,
    ...readStorage<Partial<UserProfile>>(this.PROFILE_KEY, {})
  });

  readonly addresses = signal<Address[]>([]);

  readonly initial = computed(() =>
    (this.profile().name.trim().charAt(0) || 'G').toUpperCase()
  );

  readonly defaultAddress = computed(() =>
    this.addresses().find(address => address.isDefault)
    ?? this.addresses()[0]
    ?? null
  );

  // ==========================================
  // IMAGE URL
  // ==========================================

  private getImageUrl(
    path: string | null | undefined
  ): string {

    if (!path) {
      return '';
    }

    if (
      path.startsWith('https://') ||
      path.startsWith('http://') ||
      path.startsWith('data:')
    ) {
      return path;
    }

    return `${this.websiteRoot}/${path.replace(/^\/+/, '')}`;
  }

  // ==========================================
  // API RESPONSE DATA
  // ==========================================

  private getResponseData(response: any): any {
    return response?.data ?? response;
  }

  // ==========================================
  // MAP API PROFILE TO ANGULAR PROFILE
  // ==========================================

  private mapProfile(
    data: any,
    fallbackImage = ''
  ): UserProfile {

    const imagePath =
      data?.profileImage ??
      data?.ProfileImage ??
      data?.image ??
      fallbackImage;

    return {
      name:
        data?.fullName ??
        data?.FullName ??
        data?.name ??
        DEFAULT_PROFILE.name,

      email:
        data?.email ??
        data?.Email ??
        '',

      phone:
        data?.mobileNumber ??
        data?.MobileNumber ??
        data?.phone ??
        '',

      image: this.getImageUrl(imagePath)
    };
  }

  // ==========================================
  // UPDATE LOCAL PROFILE
  // ==========================================

  update(next: UserProfile): void {

    const updatedProfile: UserProfile = {
      name: next.name?.trim() || DEFAULT_PROFILE.name,
      email: next.email?.trim() || '',
      phone: next.phone?.trim() || '',
      image: next.image || ''
    };

    this.profile.set(updatedProfile);

    writeStorage(this.PROFILE_KEY, updatedProfile);
  }

  // ==========================================
  // GET CUSTOMER PROFILE
  // GET api/Customer/profile
  // ==========================================

  loadProfile(): Observable<UserProfile> {

    return this.http
      .get<any>(`${this.apiRoot}/Customer/profile`)
      .pipe(
        map(response => {
          const data = this.getResponseData(response);

          return this.mapProfile(
            data,
            this.profile().image
          );
        }),

        tap(profile => {
          this.update(profile);
        })
      );
  }

  // ==========================================
  // UPDATE CUSTOMER PROFILE
  // PUT api/Customer/update-profile
  // ==========================================

  updateProfile(
    profile: UserProfile
  ): Observable<UserProfile> {

    const request = {
      fullName: profile.name.trim(),
      email: profile.email.trim(),
      mobileNumber: profile.phone.trim()
    };

    return this.http
      .put<any>(
        `${this.apiRoot}/Customer/update-profile`,
        request
      )
      .pipe(
        map(response => {

          const data = this.getResponseData(response);

          return this.mapProfile(
            data,
            this.profile().image
          );
        }),

        tap(updatedProfile => {
          this.update(updatedProfile);
        })
      );
  }

  // ==========================================
  // UPLOAD PROFILE IMAGE
  // POST api/Customer/upload-profile-image
  // Content-Type: multipart/form-data
  // ==========================================

  uploadProfileImage(
    file: File
  ): Observable<UserProfile> {

    const formData = new FormData();

    // Must match ProfileImageUploadDto.Image
    formData.append('Image', file, file.name);

    return this.http
      .post<any>(
        `${this.apiRoot}/Customer/upload-profile-image`,
        formData
      )
      .pipe(
        map(response => {

          const data = this.getResponseData(response);

          return this.mapProfile(
            data,
            this.profile().image
          );
        }),

        tap(updatedProfile => {
          this.update(updatedProfile);
        })
      );
  }

  // ==========================================
  // REMOVE PROFILE IMAGE
  // DELETE api/Customer/profile-image
  // ==========================================

  removeProfileImage(): Observable<UserProfile> {

    return this.http
      .delete<any>(
        `${this.apiRoot}/Customer/profile-image`
      )
      .pipe(
        map(response => {

          const data = this.getResponseData(response);

          return {
            ...this.profile(),
            image:
              data?.profileImage ??
              data?.ProfileImage ??
              ''
          };
        }),

        tap(updatedProfile => {
          this.update(updatedProfile);
        })
      );
  }

  // ==========================================
  // LOAD CUSTOMER ADDRESSES
  // ==========================================

  loadAddresses(): Observable<CustomerAddress[]> {

    return this.addressApi.getAddresses().pipe(
      tap(addresses => {
        this.addresses.set(addresses ?? []);
      })
    );
  }

  // ==========================================
  // ADD ADDRESS
  // ==========================================

  addAddress(
    address: CustomerAddressRequest
  ): Observable<any> {

    return this.addressApi.addAddress(address);
  }

  // ==========================================
  // UPDATE ADDRESS
  // ==========================================

  updateAddress(
    id: number,
    address: CustomerAddressRequest
  ): Observable<any> {

    return this.addressApi.updateAddress(id, address);
  }

  // ==========================================
  // DELETE ADDRESS
  // ==========================================

  removeAddress(id: number): Observable<any> {

    return this.addressApi.deleteAddress(id);
  }

  // ==========================================
  // SET DEFAULT ADDRESS
  // ==========================================

  setDefaultAddress(id: number): Observable<any> {

    return this.addressApi.setDefaultAddress(id);
  }

  // ==========================================
  // RESET PROFILE
  // ==========================================

  reset(): void {

    this.profile.set({ ...DEFAULT_PROFILE });

    this.addresses.set([]);

    writeStorage(
      this.PROFILE_KEY,
      this.profile()
    );
  }
}
