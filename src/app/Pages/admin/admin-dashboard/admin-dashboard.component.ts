
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css'
})
export class AdminDashboardComponent {

  readonly quickLinks = [
    {
      title: 'Manage Products',
      description: 'Manage your store catalogue',
      route: '/admin/products',
      icon: '▣'
    },
    {
      title: 'Manage Orders',
      description: 'Review and process orders',
      route: '/admin/orders',
      icon: '▤'
    },
    {
      title: 'Manage Customers',
      description: 'View registered customers',
      route: '/admin/customers',
      icon: '♙'
    },
    {
      title: 'Manage Brands',
      description: 'Organize your product brands',
      route: '/admin/brands',
      icon: '◇'
    }
  ];
}
