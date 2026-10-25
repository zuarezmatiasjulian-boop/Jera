import { Routes } from '@angular/router';
import { LoginComponent } from './login/login';
import { HomeComponent } from './home/home';
import { ProductosComponent } from './productos/productos';
import { DashboardComponent } from './dashboard/dashboard';
import { CargarProductosComponent } from './cargar-productos/cargar-productos';
import { AdminComponent } from './admin/admin';
import { CarritoComponent } from './carrito/carrito';
import { adminGuard } from './guards/admin.guard';
import { authGuard } from './guards/auth.guard';
import { clienteGuard } from './guards/cliente.guard';

import { ResetPasswordComponent } from './reset-password/reset-password';

export const routes: Routes = [
  { path: '',                 component: HomeComponent },
  { path: 'home',             component: HomeComponent },
  { path: 'productos',        component: ProductosComponent },
  { path: 'login',            component: LoginComponent },
  { path: 'reset-password',   component: ResetPasswordComponent },
  { path: 'carrito',          redirectTo: 'productos' },
  { path: 'admin',            component: AdminComponent,            canActivate: [adminGuard] },
  { path: 'dashboard',        component: DashboardComponent,        canActivate: [adminGuard] },
  { path: 'cargar-productos', component: CargarProductosComponent,  canActivate: [adminGuard] },
  { path: '**',               redirectTo: '' }   // Ruta comodín → home
];