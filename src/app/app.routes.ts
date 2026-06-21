import { Routes } from '@angular/router';
import { LoginComponent } from './login/login';
import { HomeComponent } from './home/home';
import { DashboardComponent } from './dashboard/dashboard';

export const routes: Routes = [
  { path: '',          component: HomeComponent },
  { path: 'login',     component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: '**',        redirectTo: '' }   // Ruta comodín → home
];