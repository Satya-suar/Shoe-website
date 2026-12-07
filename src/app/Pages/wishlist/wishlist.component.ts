import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';
import { CartService } from '../../Common-Service/cart.service';
import { MyServiceService } from '../../Common-Service/my-service.service';
import { WishlistItem, WishlistService } from '../../Common-Service/wishlist.service';
import { ToastService } from '../../Common-Service/toast.service';
import { RevealDirective } from '../../Shared/reveal.directive';

type WishSort = 'added' | 'price-asc' | 'price-desc' | 'name';

@Component({
  selector: 'app-wishlist',
  imports: [RouterLink, CurrencyPipe, RevealDirective],
  templateUrl: './wishlist.component.html',
  styleUrl: './wishlist.component.css'
})
export class WishlistComponent {
  wishlist = inject(WishlistService);
  cart = inject(CartService);
  private api = inject(MyServiceService);
  private toast = inject(ToastService);

  search = signal('');
  sortBy = signal<WishSort>('added');

  /**
   * A saved item only stores id, name, price and image. To show the same card as the
   * shop (brand, size, colour, stock) the full product is loaded once per item.
   * Until it arrives (or if it fails) the card simply hides those extras.
   */
  private details = signal<Record<number, any>>({});
  private requested = new Set<number>();

  constructor() {
    effect(() => {
      for (const item of this.wishlist.items()) {
        if (this.requested.has(item.id)) continue;
        this.requested.add(item.id);

        this.api.getProductDetails(item.id).subscribe({
          next: (res: any) => {
            const product = res?.data ?? res;
            if (product) {
              this.details.update(d => ({ ...d, [item.id]: product }));
            }
          },
          error: () => { /* keep the basic card */ }
        });
      }
    });
  }

  visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    let list = this.wishlist.items().filter(i => !term || i.name.toLowerCase().includes(term));

    const sort = this.sortBy();
    if (sort !== 'added') {
      list = [...list].sort((a, b) => {
        if (sort === 'price-asc') return a.price - b.price;
        if (sort === 'price-desc') return b.price - a.price;
        return a.name.localeCompare(b.name);
      });
    }
    return list;
  });

  // ---------- Card helpers ----------
  /** Full product details for a saved item (null until loaded). */
  info(item: WishlistItem): any | null {
    return this.details()[item.id] ?? null;
  }

  /** Items whose details are not loaded yet are treated as available. */
  inStock(item: WishlistItem): boolean {
    const p = this.info(item);
    return p ? !!p.isStock : true;
  }

  // ---------- Actions ----------
  addToCart(item: WishlistItem): void {
    const p = this.info(item);

    this.cart.add({
      id: item.id,
      name: item.name,
      price: item.price,
      image: item.image,
      size: p?.size != null ? String(p.size) : undefined
    });

    this.toast.show(`${item.name} added to cart`, 'success', 'bi-bag-check-fill');
  }

  moveToCart(item: WishlistItem): void {
    if (!this.inStock(item)) {
      this.toast.show(`${item.name} is out of stock`, 'info', 'bi-exclamation-circle');
      return;
    }

    this.addToCart(item);
    this.wishlist.remove(item.id);
  }

  moveAllToCart(): void {
    const items = this.wishlist.items();
    const movable = items.filter(i => this.inStock(i));
    const skipped = items.length - movable.length;

    if (movable.length === 0) {
      this.toast.show('All saved shoes are out of stock', 'info', 'bi-exclamation-circle');
      return;
    }

    for (const item of movable) {
      const p = this.info(item);
      this.cart.add({
        id: item.id,
        name: item.name,
        price: item.price,
        image: item.image,
        size: p?.size != null ? String(p.size) : undefined
      });
      this.wishlist.remove(item.id);
    }

    const text = `${movable.length} ${movable.length === 1 ? 'item' : 'items'} moved to cart`;
    this.toast.show(
      skipped > 0 ? `${text} (${skipped} out of stock kept)` : text,
      'success',
      'bi-bag-check-fill'
    );
  }

  remove(item: WishlistItem): void {
    this.wishlist.remove(item.id);
    this.toast.show('Removed from wishlist', 'info', 'bi-heart');
  }

  async clearAll(): Promise<void> {
    const result = await Swal.fire({
      title: 'Clear your wishlist?',
      text: 'All saved shoes will be removed.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, clear it',
      cancelButtonText: 'Keep them',
      confirmButtonColor: '#e10b1f',
      cancelButtonColor: '#0a0a0c'
    });
    if (result.isConfirmed) {
      [...this.wishlist.items()].forEach(i => this.wishlist.remove(i.id));
      this.toast.show('Wishlist cleared', 'info');
    }
  }
}