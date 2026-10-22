import { Component, signal, inject } from '@angular/core';
import { RouterOutlet, RouterModule, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CarritoDrawerComponent } from './carrito-drawer/carrito-drawer';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterModule, CommonModule, CarritoDrawerComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private router = inject(Router);
  protected readonly title = signal('heladeria-app');
  protected isPublicPage = signal(true);

  readonly whatsappUrl = 'https://wa.me/5491100000000?text=' +
    encodeURIComponent('¡Hola! Quisiera realizar una consulta sobre pedidos mayoristas y promociones para Helados Jera.');

  constructor() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.isPublicPage.set(!event.urlAfterRedirects.startsWith('/admin'));
      }
    });
  }
}