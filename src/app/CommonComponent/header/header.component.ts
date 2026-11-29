
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import { FormsModule } from '@angular/forms';

import {
  Router,
  RouterLink,
  RouterLinkActive
} from '@angular/router';

import { AuthService } from '../../Common-Service/auth.service';
import { CartService } from '../../Common-Service/cart.service';
import { ProfileService } from '../../Common-Service/profile.service';
import { WishlistService } from '../../Common-Service/wishlist.service';

const RECENT_KEY = 'luxekart_recent_searches';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    FormsModule
  ],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {

  // =====================================
  // SERVICES
  // =====================================

  cart = inject(CartService);
  wishlist = inject(WishlistService);
  user = inject(ProfileService);
  auth = inject(AuthService);

  private router = inject(Router);
  private host = inject(ElementRef<HTMLElement>);
  private destroyRef = inject(DestroyRef);

  // =====================================
  // USER INFORMATION
  // =====================================

  displayName = computed(() =>
    this.auth.user()?.name ||
    this.user.profile().name ||
    'Member'
  );

  displayEmail = computed(() =>
    this.auth.user()?.email ||
    this.user.profile().email ||
    ''
  );

  initial = computed(() =>
    (this.displayName().trim().charAt(0) || 'L').toUpperCase()
  );

  // =====================================
  // PANELS
  // =====================================

  searchOpen = signal(false);
  settingsOpen = signal(false);
  profileOpen = signal(false);
  menuOpen = signal(false);

  // =====================================
  // SCROLL BEHAVIOUR
  // =====================================

  scrolled = signal(false);
  hidden = signal(false);
  progress = signal(0);

  private lastY = 0;

  // =====================================
  // ANNOUNCEMENT STRIP
  // =====================================

  announceOpen = signal(true);

  announcements = [
    {
      icon: 'bi-patch-check-fill',
      text: '100% authenticated luxury'
    },
    {
      icon: 'bi-truck',
      text: 'Complimentary insured delivery on premium orders'
    },
    {
      icon: 'bi-stars',
      text: 'New season arrivals have landed'
    },
    {
      icon: 'bi-arrow-repeat',
      text: '7-day easy returns'
    }
  ];

  announceIndex = signal(0);

  currentAnnouncement = computed(() => [
    this.announcements[this.announceIndex()]
  ]);

  // =====================================
  // LOGO
  // =====================================

  letters = 'LuxeKart'.split('');

  // =====================================
  // SEARCH
  // =====================================

  query = '';

  popular = [
    'Watches',
    'Handbags',
    'Gucci',
    'Rolex',
    'Perfumes',
    'Sunglasses'
  ];

  recent = signal<string[]>(this.loadRecent());

  @ViewChild('searchInput')
  searchInput?: ElementRef<HTMLInputElement>;

  // =====================================
  // BADGE ANIMATIONS
  // =====================================

  bumpCart = signal(false);
  bumpWish = signal(false);

  // =====================================
  // CONSTRUCTOR
  // =====================================

  constructor() {

    // Rotate announcements.
    if (typeof window !== 'undefined') {

      const timer = setInterval(() => {

        this.announceIndex.update(
          i => (i + 1) % this.announcements.length
        );

      }, 4500);

      this.destroyRef.onDestroy(() => {
        clearInterval(timer);
      });
    }

    // Cart badge animation.
    let lastCart = this.cart.count();

    effect(() => {

      const currentCount = this.cart.count();

      if (currentCount !== lastCart) {

        lastCart = currentCount;

        this.pulse(this.bumpCart);
      }

    });

    // Wishlist badge animation.
    let lastWish = this.wishlist.count();

    effect(() => {

      const currentCount = this.wishlist.count();

      if (currentCount !== lastWish) {

        lastWish = currentCount;

        this.pulse(this.bumpWish);
      }

    });
  }

  // =====================================
  // PANEL TOGGLES
  // =====================================

  toggleSearch(): void {

    const next = !this.searchOpen();

    this.closeAll();

    this.searchOpen.set(next);

    if (next) {

      this.hidden.set(false);

      setTimeout(() => {
        this.searchInput?.nativeElement.focus();
      }, 50);

    }
  }

  toggleSettings(): void {

    const next = !this.settingsOpen();

    this.closeAll();

    this.settingsOpen.set(next);
  }

  toggleProfile(): void {

    const next = !this.profileOpen();

    this.closeAll();

    this.profileOpen.set(next);
  }

  toggleMenu(): void {

    const next = !this.menuOpen();

    this.closeAll();

    this.menuOpen.set(next);
  }

  closeAll(): void {

    this.searchOpen.set(false);
    this.settingsOpen.set(false);
    this.profileOpen.set(false);
    this.menuOpen.set(false);

  }

  private anyPanelOpen(): boolean {

    return (
      this.searchOpen() ||
      this.settingsOpen() ||
      this.profileOpen() ||
      this.menuOpen()
    );

  }

  // =====================================
  // SEARCH FUNCTIONS
  // =====================================

  submitSearch(): void {

    const q = this.query.trim();

    if (!q) {
      return;
    }

    this.saveRecent(q);

    this.router.navigate(
      ['/products'],
      {
        queryParams: { q }
      }
    );

    this.closeAll();
  }

  searchFor(term: string): void {

    this.query = term;

    this.submitSearch();
  }

  clearRecent(): void {

    this.recent.set([]);

    try {

      localStorage.removeItem(RECENT_KEY);

    } catch {
      // Ignore storage errors.
    }

  }

  private loadRecent(): string[] {

    try {

      const raw = localStorage.getItem(RECENT_KEY);

      const list = raw ? JSON.parse(raw) : [];

      return Array.isArray(list)
        ? list.slice(0, 5)
        : [];

    } catch {

      return [];

    }
  }

  private saveRecent(term: string): void {

    const list = [
      term,
      ...this.recent().filter(
        r => r.toLowerCase() !== term.toLowerCase()
      )
    ].slice(0, 5);

    this.recent.set(list);

    try {

      localStorage.setItem(
        RECENT_KEY,
        JSON.stringify(list)
      );

    } catch {
      // Ignore storage errors.
    }
  }

  // =====================================
  // GREETING
  // =====================================

  greeting(): string {

    const hour = new Date().getHours();

    if (hour < 12) {
      return 'Good morning';
    }

    if (hour < 17) {
      return 'Good afternoon';
    }

    return 'Good evening';
  }

  // =====================================
  // BADGE PULSE
  // =====================================

  private pulse(flag: ReturnType<typeof signal<boolean>>): void {

    setTimeout(() => {

      flag.set(true);

      setTimeout(() => {
        flag.set(false);
      }, 600);

    });

  }

  // =====================================
  // SCROLL LISTENER
  // =====================================

  @HostListener('window:scroll')
  onScroll(): void {

    const y = window.scrollY;

    this.scrolled.set(y > 8);

    const max =
      document.documentElement.scrollHeight -
      window.innerHeight;

    this.progress.set(
      max > 0
        ? Math.min(100, (y / max) * 100)
        : 0
    );

    if (this.anyPanelOpen() || y < 240) {

      this.hidden.set(false);

    } else if (y > this.lastY + 6) {

      this.hidden.set(true);

    } else if (y < this.lastY - 6) {

      this.hidden.set(false);

    }

    this.lastY = y;
  }

  // =====================================
  // WINDOW RESIZE
  // =====================================

  @HostListener('window:resize')
  onResize(): void {

    if (
      window.innerWidth >= 992 &&
      this.menuOpen()
    ) {

      this.menuOpen.set(false);

    }

  }

  // =====================================
  // OUTSIDE CLICK
  // =====================================

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {

    if (
      !this.host.nativeElement.contains(
        event.target as Node
      )
    ) {

      this.closeAll();

    }

  }

  // =====================================
  // ESCAPE KEY
  // =====================================

  @HostListener('document:keydown.escape')
  onEscape(): void {

    this.closeAll();

  }

  // =====================================
  // SEARCH SHORTCUT
  // =====================================

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {

    if (
      event.key !== '/' ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    const target = event.target as HTMLElement | null;

    const typing = !!target && (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    );

    if (typing) {
      return;
    }

    event.preventDefault();

    if (!this.searchOpen()) {
      this.toggleSearch();
    }

  }

}
