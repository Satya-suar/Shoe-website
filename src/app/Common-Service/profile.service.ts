
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { readStorage, writeStorage } from './storage';
import {
  CustomerAddress,
  CustomerAddressRequest,
  CustomerAddressService
} from './customer-address.service';
import { Observable, tap } from 'rxjs';

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  image: string;
}

export type Address = CustomerAddress;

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

  private addressApi = inject(CustomerAddressService);

  readonly profile = signal<UserProfile>({
    ...DEFAULT_PROFILE,
    ...readStorage<Partial<UserProfile>>(this.PROFILE_KEY, {})
  });

  readonly addresses = signal<Address[]>([]);

  readonly initial = computed(
    () => (this.profile().name.trim().charAt(0) || 'G').toUpperCase()
  );

  readonly defaultAddress = computed(
    () => this.addresses().find(a => a.isDefault) ?? this.addresses()[0] ?? null
  );

  update(next: UserProfile): void {
    this.profile.set({
      ...next,
      name: next.name.trim() || DEFAULT_PROFILE.name
    });

    writeStorage(this.PROFILE_KEY, this.profile());
  }

  loadAddresses(): Observable<CustomerAddress[]> {
    return this.addressApi.getAddresses().pipe(
      tap(addresses => this.addresses.set(addresses ?? []))
    );
  }

  addAddress(address: CustomerAddressRequest): Observable<any> {
    return this.addressApi.addAddress(address).pipe(
      tap(() => this.loadAddresses().subscribe())
    );
  }

  updateAddress(
    id: number,
    address: CustomerAddressRequest
  ): Observable<any> {
    return this.addressApi.updateAddress(id, address).pipe(
      tap(() => this.loadAddresses().subscribe())
    );
  }

  removeAddress(id: number): Observable<any> {
    return this.addressApi.deleteAddress(id).pipe(
      tap(() => this.loadAddresses().subscribe())
    );
  }

  setDefaultAddress(id: number): Observable<any> {
    return this.addressApi.setDefaultAddress(id).pipe(
      tap(() => this.loadAddresses().subscribe())
    );
  }

  reset(): void {
    this.profile.set({ ...DEFAULT_PROFILE });
    this.addresses.set([]);

    writeStorage(this.PROFILE_KEY, this.profile());
  }
}
