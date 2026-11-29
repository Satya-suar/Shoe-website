
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class MyServiceService {

  baseUrl = environment.apiUrl.replace(/\/$/, '');
  imageUrl = environment.imageUrl;

  constructor(
    private http: HttpClient,
    private auth: AuthService
  ) {}

  // ==========================================
  // AUTHORIZATION
  // ==========================================

  private getAdminHeaders(): HttpHeaders {
    const token = this.auth.token();

    return new HttpHeaders(
      token ? { Authorization: `Bearer ${token}` } : {}
    );
  }

  // Your environment.apiUrl is expected to end in /api/ShoeWebsite.
  // AdminCustomers is a separate controller under /api.
  private get apiRoot(): string {
    return this.baseUrl.replace(/\/ShoeWebsite$/i, '');
  }

  // ==========================================
  // BRANDS
  // ==========================================

  addBrand(brandData: FormData): Observable<any> {
    return this.http.post<any>(
      `${this.baseUrl}/add-brand`,
      brandData,
      { headers: this.getAdminHeaders() }
    );
  }

  getBrands(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/get-brands`
    );
  }

  // ==========================================
  // PRODUCTS
  // ==========================================

  addProduct(productData: FormData): Observable<any> {
    return this.http.post<any>(
      `${this.baseUrl}/add-product`,
      productData,
      { headers: this.getAdminHeaders() }
    );
  }

  updateProduct(productId: number, productData: FormData): Observable<any> {
    return this.http.put<any>(
      `${this.baseUrl}/${productId}`,
      productData,
      { headers: this.getAdminHeaders() }
    );
  }

  getAllProducts(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/get-all-products`
    );
  }

  getPopularProducts(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/get-popular-products`
    );
  }

  getProductsByBrand(brandId: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/get-products-by-brand/${brandId}`
    );
  }

  getProductDetails(productId: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/get-product-details/${productId}`
    );
  }

  // ==========================================
  // ORDERS
  // ==========================================

  placeOrder(orderData: any): Observable<any> {
    return this.http.post<any>(
      `${this.baseUrl}/buy-now`,
      orderData
    );
  }

  getOrders(): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/order-list`,
      { headers: this.getAdminHeaders() }
    );
  }

  // ==========================================
  // ADMIN CUSTOMERS
  // ==========================================

  getAdminCustomers(search: string = ''): Observable<any> {

    let params = new HttpParams();

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<any>(
      `${this.apiRoot}/AdminCustomers`,
      {
        headers: this.getAdminHeaders(),
        params
      }
    );
  }

  getAdminCustomerDetails(customerId: number): Observable<any> {
    return this.http.get<any>(
      `${this.apiRoot}/AdminCustomers/${customerId}`,
      { headers: this.getAdminHeaders() }
    );
  }

  getAdminCustomerAddresses(customerId: number): Observable<any> {
    return this.http.get<any>(
      `${this.apiRoot}/AdminCustomers/${customerId}/addresses`,
      { headers: this.getAdminHeaders() }
    );
  }

  getAdminCustomerOrders(customerId: number): Observable<any> {
    return this.http.get<any>(
      `${this.apiRoot}/AdminCustomers/${customerId}/orders`,
      { headers: this.getAdminHeaders() }
    );
  }

  updateAdminCustomerStatus(
    customerId: number,
    isActive: boolean
  ): Observable<any> {
    return this.http.put<any>(
      `${this.apiRoot}/AdminCustomers/${customerId}/status`,
      { isActive },
      { headers: this.getAdminHeaders() }
    );
  }

  // ==========================================
  // IMAGE URL
  // ==========================================

  getFullImageUrl(path: string | null | undefined): string {

    if (!path) {
      return 'assets/images/no-image.png';
    }

    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }

    return `${this.imageUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  }


  private get adminApiUrl(): string {
  return this.baseUrl.replace(/\/ShoeWebsite\/?$/i, '');
}

getAdminOrders() {
  return this.http.get<any>(`${this.adminApiUrl}/AdminOrders`);
}

getAdminOrderById(orderId: number) {
  return this.http.get<any>(
    `${this.adminApiUrl}/AdminOrders/${orderId}`
  );
}

updateAdminOrderStatus(orderId: number, orderStatus: string) {
  return this.http.put<any>(
    `${this.adminApiUrl}/AdminOrders/${orderId}/status`,
    { orderStatus }
  );
}
}
