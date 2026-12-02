
import {
  Component,
  Input,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

import { MyServiceService } from '../../Common-Service/my-service.service';
import { CartService } from '../../Common-Service/cart.service';
import { WishlistService } from '../../Common-Service/wishlist.service';
import { ToastService } from '../../Common-Service/toast.service';

@Component({
  selector: 'app-card',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink
  ],
  templateUrl: './card.component.html',
  styleUrl: './card.component.css'
})
export class CardComponent {

  // Product information
  @Input() product: any;

  // Product image URL
  imageUrl: string;

  // Services
  cart = inject(CartService);
  wishlist = inject(WishlistService);

  private toast = inject(ToastService);

  // Add-to-cart confirmation state
  added = signal(false);

  constructor(
    private myService: MyServiceService
  ) {
    this.imageUrl = this.myService.imageUrl;
  }

  // Toggle wishlist
  toggleWishlist(): void {

    const wasSaved = this.wishlist.has(
      this.product.productId
    );

    this.wishlist.toggle({
      id: this.product.productId,
      name: this.product.productName,
      price: Number(this.product.price),
      image: this.imageUrl + this.product.productImage
    });

    this.toast.show(
      wasSaved
        ? 'Removed from wishlist'
        : 'Saved to wishlist',
      wasSaved ? 'info' : 'success',
      'bi-heart-fill'
    );

  }

  // Add product to cart
  addToCart(): void {

    if (!this.product.isStock) {
      return;
    }

    this.cart.add({
      id: this.product.productId,
      name: this.product.productName,
      price: Number(this.product.price),
      image: this.imageUrl + this.product.productImage,
      size:
        this.product.size != null
          ? String(this.product.size)
          : undefined
    });

    this.toast.show(
      `${this.product.productName} added to cart`,
      'success',
      'bi-bag-check-fill'
    );

    this.added.set(true);

    setTimeout(() => {
      this.added.set(false);
    }, 1500);

  }

}
