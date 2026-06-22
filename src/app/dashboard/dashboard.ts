import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class DashboardComponent implements OnInit {

  username: string = 'Usuario';
  usernameInitial: string = 'U';
  currentDate: string = '';

  ultimasVentas = [
    { id: '001', cliente: 'Supermercado El Rey', productos: 'Choc. Premium x24', fecha: '04/06/2026', total: '10.080', estado: 'completado', estadoLabel: '✅ Entregado' },
    { id: '002', cliente: 'Kiosco del Centro', productos: 'Frutilla x12', fecha: '04/06/2026', total: '4.200', estado: 'completado', estadoLabel: '✅ Entregado' },
    { id: '003', cliente: 'Buffet Escuela N°7', productos: 'Dulce de Leche x18', fecha: '03/06/2026', total: '6.840', estado: 'pendiente', estadoLabel: '🕐 Pendiente' },
    { id: '004', cliente: 'Bar La Esquina', productos: 'Limón Sorbete x6', fecha: '03/06/2026', total: '2.040', estado: 'cancelado', estadoLabel: '❌ Cancelado' },
    { id: '005', cliente: 'Restaurant Familiar', productos: 'Mango x12 + Frutilla x6', fecha: '02/06/2026', total: '6.780', estado: 'completado', estadoLabel: '✅ Entregado' },
  ];

  constructor(private router: Router) {}

  ngOnInit(): void {
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
      return;
    }

    // Recupera el usuario del sessionStorage (guardado al hacer login)
    const savedUsername = sessionStorage.getItem('username');
    if (!savedUsername) {
      // Si no hay sesión, redirige al login
      this.router.navigate(['/login']);
      return;
    }
    this.username = savedUsername;
    this.usernameInitial = savedUsername.charAt(0).toUpperCase();

    // Fecha actual formateada
    const now = new Date();
    this.currentDate = now.toLocaleDateString('es-AR', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }

  logout(): void {
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('id_usuario');
    this.router.navigate(['/']);
  }
}
