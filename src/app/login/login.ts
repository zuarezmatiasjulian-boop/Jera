import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class LoginComponent {

  // Modo actual: 'initial' | 'login' | 'register' | 'forgot'
  public mode: string = 'initial';

  // ── INICIAR SESION ─────────────────────────────────────────────────────────
  public loginCorreo:   string  = '';
  public loginPassword: string  = '';
  public showPassword:  boolean = false;

  // ── REGISTRO ───────────────────────────────────────────────────────────────
  // Campos requeridos por la BD heladeriajera.usuarios
  public regNombre:    string  = '';
  public regApellido:  string  = '';
  public regCorreo:    string  = '';
  public regPassword:  string  = '';
  public regConfirm:   string  = '';
  public regTelefono:  string  = '';
  public regCuil:      string  = '';
  public regDireccion: string  = '';
  public regCiudad:    string  = '';
  public showRegPassword: boolean = false;
  public showRegConfirm:  boolean = false;

  // ── RECUPERAR CONTRASENA ──────────────────────────────────────────────────
  public forgotCorreo: string = '';

  // ── ESTADO COMPARTIDO ─────────────────────────────────────────────────────
  public errorMsg:   string  = '';
  public successMsg: string  = '';
  public loading:    boolean = false;

  constructor(private router: Router) {}

  // ── Helpers ───────────────────────────────────────────────────────────────

  get loginComplete(): boolean {
    return this.loginCorreo.trim() !== '' && this.loginPassword.trim() !== '';
  }

  private isPasswordSegura(pass: string): boolean {
    return (
      pass.length >= 8 &&
      /[a-zA-Z]/.test(pass) &&
      /[0-9]/.test(pass)
    );
  }

  changeMode(newMode: string): void {
    this.mode       = newMode;
    this.errorMsg   = '';
    this.successMsg = '';
  }

  // ── E2 — INICIAR SESION ───────────────────────────────────────────────────
  async iniciarSesion(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg = '';
    this.loading  = true;

    try {
      const response = await fetch('http://localhost/sistema-ventas/login.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo:    this.loginCorreo,
          contrasena: this.loginPassword
        })
      });

      const resultado = await response.json();

      if (response.ok) {
        sessionStorage.setItem('id_usuario', resultado.id_usuario);
        sessionStorage.setItem('nombre',     resultado.nombre);
        sessionStorage.setItem('apellido',   resultado.apellido);
        sessionStorage.setItem('correo',     resultado.correo);
        sessionStorage.setItem('rol',        resultado.rol);
        this.router.navigate(['/dashboard']);
      } else {
        this.errorMsg = resultado.mensaje || 'Correo o contrasena incorrectos.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }

  // ── E1 — REGISTRO ─────────────────────────────────────────────────────────
  async registrarUsuario(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg   = '';
    this.successMsg = '';

    if (this.regPassword !== this.regConfirm) {
      this.errorMsg = 'Las contraseñas no coinciden.';
      return;
    }
    if (!this.isPasswordSegura(this.regPassword)) {
      this.errorMsg = 'La contraseña debe tener mínimo 8 caracteres, incluyendo letras y números.';
      return;
    }

    this.loading = true;

    try {
      const response = await fetch('http://localhost/sistema-ventas/registro.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre:    this.regNombre,
          apellido:  this.regApellido,
          correo:    this.regCorreo,
          contrasena: this.regPassword,
          telefono:  this.regTelefono,
          cuil:      this.regCuil,
          direccion: this.regDireccion,
          ciudad:    this.regCiudad
        })
      });

      const resultado = await response.json();

      if (response.ok) {
        this.successMsg = resultado.mensaje;
        this.regNombre = this.regApellido = this.regCorreo = this.regPassword =
          this.regConfirm = this.regTelefono = this.regCuil =
          this.regDireccion = this.regCiudad = '';
        setTimeout(() => {
          this.successMsg = '';
          this.mode = 'login';
        }, 2000);
      } else {
        this.errorMsg = resultado.mensaje || 'Ocurrio un error al registrarse.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }

  // ── F4 — RECUPERAR CONTRASENA ─────────────────────────────────────────────
  async solicitarRecuperacion(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg   = '';
    this.successMsg = '';
    this.loading    = true;

    try {
      const response = await fetch('http://localhost/sistema-ventas/recuperar.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: this.forgotCorreo })
      });

      const resultado = await response.json();

      if (response.ok) {
        this.successMsg = resultado.mensaje;
        this.forgotCorreo = '';
      } else {
        this.errorMsg = resultado.mensaje || 'No se encontro una cuenta con ese correo.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }
}
