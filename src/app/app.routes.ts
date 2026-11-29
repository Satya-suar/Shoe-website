
import { Routes } from '@angular/router';

import { HomeComponent } from './Pages/home/home.component';
import { ProductListComponent } from './Pages/product-list/product-list.component';
import { ProductDetailsComponent } from './Pages/product-details/product-details.component';
import { BrandsComponent } from './Pages/brands/brands.component';
import { OrderDetailsComponent } from './Pages/order-details/order-details.component';
import { AddBrandComponent } from './Pages/add-brand/add-brand.component';
import { AddProductComponent } from './Pages/add-product/add-product.component';
import { ProfileComponent } from './Pages/profile/profile.component';
import { ContactComponent } from './Pages/contact/contact.component';
import { AboutComponent } from './Pages/about/about.component';
import { RegisterPageComponent } from './Pages/register-page/register-page.component';

import { authGuard, guestGuard } from './Common-Service/auth.guard';
import { adminGuard } from './Common-Service/admin.guard';
import { invoiceGuard } from './Common-Service/invoice.guard';

import { LogoutPageComponent } from './Login/logout-page/logout-page.component';
import { LoginPageComponent } from './Login/login-page/login-page.component';

export const routes: Routes = [

  // =====================================
  // HOME
  // =====================================

  {
    path: '',
    component: HomeComponent,
    title: 'LuxeKart | Home'
  },

  // =====================================
  // ACCOUNT ACCESS
  // =====================================

  {
    path: 'login',
    component: LoginPageComponent,
    canActivate: [guestGuard],
    title: 'LuxeKart | Sign in'
  },

  {
    path: 'register',
    component: RegisterPageComponent,
    canActivate: [guestGuard],
    title: 'LuxeKart | Create account'
  },

  {
    path: 'logout',
    component: LogoutPageComponent,
    title: 'LuxeKart | Sign out'
  },

  // =====================================
  // PUBLIC PAGES
  // =====================================

  {
    path: 'products',
    component: ProductListComponent,
    title: 'LuxeKart | Collections'
  },

  {
    path: 'products/:id',
    component: ProductDetailsComponent,
    title: 'LuxeKart | Product Details'
  },

  {
    path: 'brands',
    component: BrandsComponent,
    title: 'LuxeKart | Brands'
  },

  {
    path: 'about',
    component: AboutComponent,
    title: 'LuxeKart | About Us'
  },

  {
    path: 'contact',
    component: ContactComponent,
    title: 'LuxeKart | Concierge'
  },

  {
    path: 'help-center',
    loadComponent: () =>
      import('./Pages/help-center/help-center.component')
        .then(m => m.HelpCenterComponent),
    title: 'LuxeKart | Help Center'
  },

  {
    path: 'cart',
    loadComponent: () =>
      import('./Pages/cart/cart.component')
        .then(m => m.CartComponent),
    title: 'LuxeKart | Cart'
  },

  {
    path: 'wishlist',
    loadComponent: () =>
      import('./Pages/wishlist/wishlist.component')
        .then(m => m.WishlistComponent),
    title: 'LuxeKart | Wishlist'
  },

  {
    path: 'shop',
    redirectTo: 'products',
    pathMatch: 'full'
  },

  // =====================================
  // CHECKOUT
  // =====================================

  {
    path: 'checkout',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./Pages/checkout/checkout.component')
        .then(m => m.CheckoutComponent),
    title: 'LuxeKart | Checkout'
  },

  {
    path: 'checkout/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./Pages/checkout/checkout.component')
        .then(m => m.CheckoutComponent),
    title: 'LuxeKart | Checkout'
  },

  // =====================================
  // INVOICE
  // =====================================

  {
    path: 'invoice/:no',
    canActivate: [authGuard, invoiceGuard],
    runGuardsAndResolvers: 'always',
    loadComponent: () =>
      import('./Pages/invoice/invoice.component')
        .then(m => m.InvoiceComponent),
    title: 'LuxeKart | Invoice'
  },

  // =====================================
  // CUSTOMER ACCOUNT
  // =====================================

  {
    path: 'orders',
    component: OrderDetailsComponent,
    canActivate: [authGuard],
    title: 'LuxeKart | My Orders'
  },

  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [authGuard],
    title: 'LuxeKart | My Profile'
  },

  {
    path: 'settings',
    canActivate: [authGuard, invoiceGuard],
    loadComponent: () =>
      import('./Pages/settings/settings.component')
        .then(m => m.SettingsComponent),
    title: 'LuxeKart | Settings'
  },

  // =====================================
// ADMIN PANEL
// =====================================

{
  path: 'admin',

  loadComponent: () =>
    import('./Pages/admin/admin-layout/admin-layout.component')
      .then(m => m.AdminLayoutComponent),

  canActivate: [adminGuard],
  canActivateChild: [adminGuard],

  children: [

    // Open Admin Dashboard by default
    {
      path: '',
      loadComponent: () =>
        import('./Pages/admin/admin-dashboard/admin-dashboard.component')
          .then(m => m.AdminDashboardComponent),
      pathMatch: 'full',
      title: 'LuxeKart Admin | Dashboard'
    },

    {
      path: 'products',
      loadComponent: () =>
        import('./Pages/admin/admin-products/admin-products.component')
          .then(m => m.AdminProductsComponent),
      title: 'LuxeKart Admin | Products'
    },

    {
      path: 'brands',
      loadComponent: () =>
        import('./Pages/admin/admin-brands/admin-brands.component')
          .then(m => m.AdminBrandsComponent),
      title: 'LuxeKart Admin | Brands'
    },

    {
      path: 'customers',
      loadComponent: () =>
        import('./Pages/admin/admin-customers/admin-customers.component')
          .then(m => m.AdminCustomersComponent),
      title: 'LuxeKart Admin | Customers'
    },

    {
      path: 'orders',
      loadComponent: () =>
        import('./Pages/admin/admin-orders/admin-orders.component')
          .then(m => m.AdminOrdersComponent),
      title: 'LuxeKart Admin | Orders'
    }

  ]
},

  // =====================================
  // ADMIN PRODUCT AND BRAND ENTRY PAGES
  // =====================================

  {
    path: 'add-product',
    component: AddProductComponent,
    canActivate: [adminGuard],
    title: 'LuxeKart Admin | Add Product'
  },

  {
    path: 'add-brand',
    component: AddBrandComponent,
    canActivate: [adminGuard],
    title: 'LuxeKart Admin | Add Brand'
  },

  // =====================================
  // UNKNOWN ROUTES
  // =====================================

  {
    path: '**',
    redirectTo: ''
  }

];
