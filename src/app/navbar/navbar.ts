import { Component, OnInit, OnDestroy, DoCheck, HostListener, Inject, PLATFORM_ID, ChangeDetectorRef } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule, Router, NavigationStart, NavigationEnd, ActivatedRoute } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { CarritoService } from '../services/carrito.service';

@Component({
  selector: 'app-navbar, app-header',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css'
})
export class NavbarComponent implements OnInit, OnDestroy, DoCheck {
  navScrolled = false;
  activeSection = 'inicio';
  isHome = false;
  isProductos = false;

  isLoggedIn = false;
  isAdmin = false;
  isCliente = false;
  userName = '';

  private routerSub?: Subscription;
  private sessionSub?: Subscription;
  private fragmentSub?: Subscription;

  constructor(
    public authService: AuthService,
    public carritoService: CarritoService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    // Evaluación INMEDIATA del estado de sesión en el constructor
    this.checkSession();
  }

  ngOnInit(): void {
    this.updateRouteState(this.router.url);
    // Evaluación INMEDIATA en ngOnInit()
    this.checkSession();
    this.cdr.markForCheck();

    // Suscripción reactiva a eventos del Router (NavigationStart y NavigationEnd)
    this.routerSub = this.router.events.pipe(
      filter((e): e is NavigationStart | NavigationEnd => e instanceof NavigationStart || e instanceof NavigationEnd)
    ).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.updateRouteState(event.urlAfterRedirects || event.url);
      }
      this.checkSession();
      this.cdr.markForCheck();
    });

    // Suscripción reactiva al stream de sesión de AuthService
    this.sessionSub = this.authService.session$.subscribe(() => {
      this.checkSession();
      this.cdr.markForCheck();
    });

    this.fragmentSub = this.route.fragment.subscribe(fragment => {
      if (fragment && this.isHome && isPlatformBrowser(this.platformId)) {
        setTimeout(() => {
          this.scrollToSection(fragment);
        }, 150);
      }
    });
  }

  ngDoCheck(): void {
    const currentLogged = this.authService.isLoggedIn();
    if (this.isLoggedIn !== currentLogged) {
      this.checkSession();
      this.cdr.markForCheck();
    }
  }

  ngOnDestroy(): void {
    if (this.routerSub) this.routerSub.unsubscribe();
    if (this.sessionSub) this.sessionSub.unsubscribe();
    if (this.fragmentSub) this.fragmentSub.unsubscribe();
  }

  private updateRouteState(url: string): void {
    const cleanUrl = url.split('#')[0].split('?')[0];
    this.isHome = cleanUrl === '' || cleanUrl === '/' || cleanUrl === '/home';
    this.isProductos = cleanUrl === '/productos' || cleanUrl.startsWith('/productos/');
    if (this.isHome && isPlatformBrowser(this.platformId)) {
      this.updateActiveSectionOnScroll();
    }
  }

  get carritoTotalItems(): number {
    return this.carritoService.totalItems();
  }

  abrirCarrito(event?: Event): void {
    if (event) event.preventDefault();
    this.carritoService.cargarCarrito().subscribe();
    this.carritoService.openDrawer();
  }

  checkSession(): void {
    this.isLoggedIn = this.authService.isLoggedIn();
    this.isAdmin    = this.authService.isAdministrador();
    this.isCliente  = this.authService.isCliente();
    const session   = this.authService.getSession();
    if (session) {
      this.userName = session.nombre || session.username;
    } else {
      this.userName = '';
    }
    this.cdr.markForCheck();
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.checkSession();
    this.router.navigate(['/']);
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.navScrolled = window.scrollY > 60;
    if (this.isHome) {
      this.updateActiveSectionOnScroll();
    }
  }

  private updateActiveSectionOnScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (window.scrollY < 80) {
      this.activeSection = 'inicio';
      return;
    }

    const sections = ['inicio', 'seccion-promociones', 'promociones', 'nosotros', 'contacto'];
    let current = 'inicio';
    for (const id of sections) {
      const el = document.getElementById(id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= 120) {
          current = (id === 'seccion-promociones') ? 'promociones' : id;
        }
      }
    }
    this.activeSection = current;
  }

  navegarA(sectionId: string, event?: Event): void {
    if (event) event.preventDefault();

    if (sectionId === 'inicio') {
      if (this.isHome) {
        if (isPlatformBrowser(this.platformId)) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (window.location.hash) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }
        this.activeSection = 'inicio';
      } else {
        this.router.navigate(['/home']).then(() => {
          if (isPlatformBrowser(this.platformId)) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
      }
      return;
    }

    if (this.isHome) {
      this.scrollToSection(sectionId);
    } else {
      // Redirige al inicio (/home#seccion-promociones) y luego realiza el scroll al bloque
      const fragment = (sectionId === 'promociones') ? 'seccion-promociones' : sectionId;
      this.router.navigate(['/home'], { fragment }).then(() => {
        if (isPlatformBrowser(this.platformId)) {
          setTimeout(() => {
            this.scrollToSection(fragment);
          }, 200);
        }
      });
    }
  }

  private scrollToSection(sectionId: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const targetId = (sectionId === 'promociones' || sectionId === 'seccion-promociones')
      ? (document.getElementById('seccion-promociones') ? 'seccion-promociones' : 'promociones')
      : sectionId;

    const el = document.getElementById(targetId) || document.getElementById(sectionId);
    if (el) {
      const navbarOffset = 80;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navbarOffset;

      window.scrollTo({
        top: Math.max(0, offsetPosition),
        behavior: 'smooth'
      });
      this.activeSection = (sectionId === 'seccion-promociones') ? 'promociones' : sectionId;
    }
  }
}

export { NavbarComponent as HeaderComponent };
