
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { CheckoutApiService } from './checkout-api.service';

export const invoiceGuard: CanActivateFn = (route, state) => {

  const checkoutApi = inject(CheckoutApiService);
  const router = inject(Router);

  const orderId = Number(route.paramMap.get('no'));

  console.log('[Invoice Guard] Executing for:', state.url);
  console.log('[Invoice Guard] Order ID:', orderId);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    console.warn('[Invoice Guard] Invalid order ID');
    return router.createUrlTree(['/orders']);
  }

  return checkoutApi.getMyOrders().pipe(

    map((response: any) => {

      const orders = response?.data;

      console.log('[Invoice Guard] API response:', response);

      if (!Array.isArray(orders)) {
        console.error('[Invoice Guard] Orders data is invalid');
        return router.createUrlTree(['/orders']);
      }

      const order = orders.find(
        (item: any) => Number(item.orderId) === orderId
      );

      console.log('[Invoice Guard] Matching order:', order);

      // Block if the order does not belong to the logged-in
      // customer's returned order list.
      if (!order) {
        console.warn('[Invoice Guard] Order not found');
        return router.createUrlTree(['/orders']);
      }

      // Require both backend permission and Completed status.
      const isCompleted =
        String(order.orderStatus ?? '').trim().toLowerCase() === 'completed';

      const hasInvoicePermission =
        order.canViewInvoice === true;

      if (isCompleted && hasInvoicePermission) {
        console.log('[Invoice Guard] Access granted');
        return true;
      }

      console.warn('[Invoice Guard] Access denied', {
        orderStatus: order.orderStatus,
        canViewInvoice: order.canViewInvoice
      });

      return router.createUrlTree(['/orders']);

    }),

    catchError(error => {

      console.error('[Invoice Guard] API verification failed:', error);

      return of(router.createUrlTree(['/orders']));

    })

  );
};
