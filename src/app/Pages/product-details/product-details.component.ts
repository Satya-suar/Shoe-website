
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { MyServiceService } from '../../Common-Service/my-service.service';
import { CartService } from '../../Common-Service/cart.service';
import { WishlistService } from '../../Common-Service/wishlist.service';
import { ToastService } from '../../Common-Service/toast.service';

import { RevealDirective } from '../../Shared/reveal.directive';

const MAX_THUMBS = 3;

@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [CommonModule, RouterLink, RevealDirective],
  templateUrl: './product-details.component.html',
  styleUrl: './product-details.component.css'
})
export class ProductDetailsComponent implements OnInit {

  product: any = null;

  isLoading = true;
  notFound = false;

  imageUrl: string;
  qty = 1;

  // Index 0 = main image; indexes 1-3 = thumbnails.
  images: string[] = [];

  cart = inject(CartService);
  wishlist = inject(WishlistService);
  private toast = inject(ToastService);

  constructor(
    private route: ActivatedRoute,
    private myService: MyServiceService,
    private router: Router
  ) {
    this.imageUrl = this.myService.imageUrl;
  }

  // --------------------------------------------------
  // IMAGE URL
  // --------------------------------------------------

  private toUrl(path: string): string {
    const value = String(path ?? '').trim();

    if (!value) {
      return '';
    }

    // Already a complete URL or browser-generated image URL.
    if (/^(https?:|data:|blob:)/i.test(value)) {
      return value;
    }

    const base = String(this.imageUrl ?? '').replace(/\/+$/, '');
    const cleanPath = value.replace(/^\/+/, '');

    return `${base}/${cleanPath}`;
  }

  // --------------------------------------------------
  // READ ADDITIONAL IMAGES FROM API
  // --------------------------------------------------

  private extraImageNames(p: any): string[] {

    const possibleArrays = [
      p?.additionalImages,
      p?.galleryImages,
      p?.productImages,
      p?.images
    ];

    const rawImages: any[] = [];

    for (const collection of possibleArrays) {
      if (Array.isArray(collection)) {
        rawImages.push(...collection);
      }
    }

    return rawImages
      .map((item: any) => {

        if (typeof item === 'string') {
          return item;
        }

        if (item && typeof item === 'object') {
          return (
            item.imagePath ??
            item.imageUrl ??
            item.imageName ??
            item.productImage ??
            item.image ??
            ''
          );
        }

        return '';
      })
      .filter((path: any) =>
        typeof path === 'string' && path.trim().length > 0
      );
  }

  // --------------------------------------------------
  // BUILD PRODUCT GALLERY
  // --------------------------------------------------

  private buildGallery(p: any): void {

    const mainImage = p?.productImage
      ? [p.productImage]
      : [];

    const additionalImages = this.extraImageNames(p);

    const allImages = [
      ...mainImage,
      ...additionalImages
    ];

    // Remove duplicate paths and keep main + maximum 3 extras.
    const uniqueImages = [...new Set(allImages)]
      .slice(0, MAX_THUMBS + 1);

    this.images = uniqueImages
      .map(path => this.toUrl(path))
      .filter(path => path.length > 0);

    console.log('Product details response:', p);
    console.log('Gallery images:', this.images);
  }

  // --------------------------------------------------
  // MAIN IMAGE
  // --------------------------------------------------

  get mainImage(): string {
    return this.images[0] ?? '';
  }

  // Always return exactly 3 thumbnail slots.
  // Empty slots display placeholders in the HTML.
  get thumbSlots(): (string | null)[] {

    const actualThumbs = this.images.slice(1, MAX_THUMBS + 1);

    return [
      actualThumbs[0] ?? null,
      actualThumbs[1] ?? null,
      actualThumbs[2] ?? null
    ];
  }

  // --------------------------------------------------
  // SWAP MAIN IMAGE WITH THUMBNAIL
  // --------------------------------------------------

  swapImage(thumbIndex: number): void {

    const targetIndex = thumbIndex + 1;

    if (
      targetIndex < 1 ||
      targetIndex >= this.images.length
    ) {
      return;
    }

    const updatedImages = [...this.images];

    [
      updatedImages[0],
      updatedImages[targetIndex]
    ] = [
      updatedImages[targetIndex],
      updatedImages[0]
    ];

    this.images = updatedImages;
  }

  // --------------------------------------------------
  // REMOVE BROKEN IMAGE
  // --------------------------------------------------

  dropImage(src: string): void {

    if (!src || this.images[0] === src) {
      return;
    }

    this.images = this.images.filter(image => image !== src);
  }

  onMainImageError(): void {

    console.error('Main product image could not be loaded:', this.mainImage);

    // Do not repeatedly show a broken image.
    this.images = this.images.filter((image, index) => index !== 0);
  }

  // --------------------------------------------------
  // QUANTITY
  // --------------------------------------------------

  changeQty(delta: number): void {

    this.qty = Math.min(
      10,
      Math.max(1, this.qty + delta)
    );
  }

  // --------------------------------------------------
  // ADD TO CART
  // --------------------------------------------------

  addToCart(): void {

    if (!this.product?.isStock) {
      return;
    }

    this.cart.add(
      {
        id: this.product.productId,
        name: this.product.productName,
        price: Number(this.product.price),
        image: this.mainImage,
        size: this.product.size != null
          ? String(this.product.size)
          : undefined
      },
      this.qty
    );

    this.toast.show(
      `${this.qty} x ${this.product.productName} added to cart`,
      'success',
      'bi-bag-check-fill'
    );
  }

  // --------------------------------------------------
  // WISHLIST
  // --------------------------------------------------

  toggleWishlist(): void {

    if (!this.product) {
      return;
    }

    const wasSaved = this.wishlist.has(
      this.product.productId
    );

    this.wishlist.toggle({
      id: this.product.productId,
      name: this.product.productName,
      price: Number(this.product.price),
      image: this.mainImage
    });

    this.toast.show(
      wasSaved
        ? 'Removed from wishlist'
        : 'Saved to wishlist',
      wasSaved ? 'info' : 'success',
      'bi-heart-fill'
    );
  }

  // --------------------------------------------------
  // BUY NOW
  // --------------------------------------------------

  goToCheckout(): void {

    if (!this.product || !this.product.isStock) {
      return;
    }

    this.router.navigate(
      ['/checkout', this.product.productId],
      {
        queryParams: {
          quantity: this.qty
        }
      }
    );
  }

  // --------------------------------------------------
  // LOAD PRODUCT
  // --------------------------------------------------

  ngOnInit(): void {

    this.route.paramMap.subscribe(params => {

      const id = Number(params.get('id'));

      if (id > 0) {
        this.loadProduct(id);
      } else {
        this.product = null;
        this.images = [];
        this.isLoading = false;
        this.notFound = true;
      }
    });
  }

  loadProduct(id: number): void {

    this.isLoading = true;
    this.notFound = false;
    this.product = null;
    this.qty = 1;
    this.images = [];

    this.myService.getProductDetails(id).subscribe({

      next: (res: any) => {

        // Supports the response wrapper used by your API.
        this.product = res?.data ?? null;

        if (this.product) {
          this.buildGallery(this.product);
        }

        this.isLoading = false;
        this.notFound = !this.product;
      },

      error: (error: any) => {

        console.error('Unable to load product details:', error);

        this.product = null;
        this.images = [];
        this.isLoading = false;
        this.notFound = true;
      }
    });
  }
}
