
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { AUTH_CONFIG } from './auth.config';

export interface CheckoutItemRequest {
  productId: number;
  quantity: number;
}

export interface PlaceOrderRequest {
  addressId: number;
  paymentMethod: string;
  items: CheckoutItemRequest[];
}

@Injectable({
  providedIn: 'root'
})
export class CheckoutApiService {

  private http = inject(HttpClient);

  private readonly baseUrl =
    `${AUTH_CONFIG.apiRoot}/Checkout`;

  // =====================================
  // PLACE ORDER
  // POST: api/Checkout/place-order
  // =====================================

  placeOrder(request: PlaceOrderRequest): Observable<any> {

    return this.http.post<any>(
      `${this.baseUrl}/place-order`,
      request
    );
  }

  // =====================================
  // GET MY ORDERS
  // GET: api/Checkout/my-orders
  // =====================================

  getMyOrders(): Observable<any> {

    return this.http.get<any>(
      `${this.baseUrl}/my-orders`
    );
  }

  // =====================================
  // GET ORDER DETAILS
  // GET: api/Checkout/order-details/{orderId}
  // =====================================

  getOrderDetails(orderId: number): Observable<any> {

    return this.http.get<any>(
      `${this.baseUrl}/order-details/${orderId}`
    );
  }
}
