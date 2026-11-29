
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { AUTH_CONFIG } from './auth.config';

export interface CustomerAddress {
  addressId: number;
  customerId?: number;
  fullName: string;
  mobileNumber: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
  addressType: 'Home' | 'Work' | 'Other';
  isDefault: boolean;
  createdDate?: string;
}

export interface CustomerAddressRequest {
  fullName: string;
  mobileNumber: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
  addressType: 'Home' | 'Work' | 'Other';
  isDefault: boolean;
}

interface ApiResponse<T> {
  success?: boolean;
  message?: string;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class CustomerAddressService {
  private http = inject(HttpClient);

  private readonly baseUrl =
    `${AUTH_CONFIG.apiRoot}/CustomerAddress`;

  private unwrap<T>(response: ApiResponse<T> | T): T {
    if (
      response &&
      typeof response === 'object' &&
      'data' in response
    ) {
      return (response as ApiResponse<T>).data;
    }

    return response as T;
  }

  getAddresses(): Observable<CustomerAddress[]> {
    return this.http
      .get<ApiResponse<CustomerAddress[]> | CustomerAddress[]>(
        `${this.baseUrl}/get-addresses`
      )
      .pipe(map(response => this.unwrap(response)));
  }

  getAddress(id: number): Observable<CustomerAddress> {
    return this.http
      .get<ApiResponse<CustomerAddress> | CustomerAddress>(
        `${this.baseUrl}/get-address/${id}`
      )
      .pipe(map(response => this.unwrap(response)));
  }

  addAddress(
    address: CustomerAddressRequest
  ): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/add-address`,
      address
    );
  }

  updateAddress(
    id: number,
    address: CustomerAddressRequest
  ): Observable<any> {
    return this.http.put(
      `${this.baseUrl}/update-address/${id}`,
      address
    );
  }

  deleteAddress(id: number): Observable<any> {
    return this.http.delete(
      `${this.baseUrl}/delete-address/${id}`
    );
  }

  setDefaultAddress(id: number): Observable<any> {
    return this.http.put(
      `${this.baseUrl}/set-default/${id}`,
      {}
    );
  }
}
