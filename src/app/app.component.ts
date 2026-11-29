import { Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { HeaderComponent } from './CommonComponent/header/header.component';
import { FooterComponent } from './CommonComponent/footer/footer.component';
import { ToastComponent } from './CommonComponent/toast/toast.component';
import { CursorComponent } from './Shared/cursor/cursor.component';

// Exact pages that show NO header and NO footer.
const HIDE_CHROME_ON = ['/login', '/register'];

// Any page starting with these shows NO header and NO footer.
// '/admin' covers /admin, /admin/products, /admin/orders, /admin/customers, /admin/brands.
// Add '/add-product' and '/add-brand' here too if they use the admin layout.
const HIDE_CHROME_PREFIXES = ['/admin'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent, ToastComponent, CursorComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'FinalExamProject';

  private router = inject(Router);

  // Starts from the real address bar, so opening /register or /admin directly never flashes the header.
  private url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: typeof window !== 'undefined' ? window.location.pathname : '/' },
  );

  // True on storefront pages, false on login, register and admin pages.
  showChrome = computed(() => {
    const path = this.url().split('?')[0].split('#')[0];

    const hiddenExact = HIDE_CHROME_ON.includes(path);
    const hiddenPrefix = HIDE_CHROME_PREFIXES.some(
      (p) => path === p || path.startsWith(p + '/'),
    );

    return !(hiddenExact || hiddenPrefix);
  });
}