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

  // ── MODO ACTUAL ────────────────────────────────────────────────────────────
  // 'initial' | 'login' | 'register' | 'forgot'
  public mode: string = 'initial';

  // ── CAMPOS INICIAR SESIÓN ──────────────────────────────────────────────────
  public usernameField: string  = '';
  public passwordField: string  = '';
  public showPassword:  boolean = false;   // F2: ver/ocultar contraseña

  // ── CAMPOS REGISTRO ────────────────────────────────────────────────────────
  public regNombre:       string  = '';
  public regUsername:     string  = '';
  public regEmail:        string  = '';
  public regPassword:     string  = '';
  public regConfirm:      string  = '';
  public showRegPassword: boolean = false;
  public showRegConfirm:  boolean = false;

  // ── CAMPOS RECUPERAR CONTRASEÑA ────────────────────────────────────────────
  public forgotEmail: string = '';

  // ── ESTADO COMPARTIDO ──────────────────────────────────────────────────────
  public errorMsg:   string  = '';
  public successMsg: string  = '';
  public loading:    boolean = false;

  constructor(private router: Router) {}

  // ──────────────────────────────────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────────────────────────────────

  /** NF1 (btn): contraste diferente cuando los campos están completos */
  get loginComplete(): boolean {
    return this.usernameField.trim() !== '' && this.passwordField.trim() !== '';
  }

  /**
   * NF1 de contraseña:
   * Mínimo 8 caracteres, incluyendo letras y números.
   */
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

  // ──────────────────────────────────────────────────────────────────────────
  // E2 — INICIAR SESIÓN
  // ──────────────────────────────────────────────────────────────────────────
  async iniciarSesion(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg = '';
    this.loading  = true;

    try {
      const response = await fetch('http://localhost/sistema-ventas/login.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: this.usernameField,
          password: this.passwordField
        })
      });

      const resultado = await response.json();

      if (response.ok) {
        sessionStorage.setItem('username',   resultado.username);
        sessionStorage.setItem('id_usuario', resultado.id_usuario);
        this.router.navigate(['/dashboard']);
      } else {
        this.errorMsg = resultado.mensaje || 'Usuario o contraseña incorrectos.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // E1 — REGISTRO
  // ──────────────────────────────────────────────────────────────────────────
  async registrarUsuario(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg   = '';
    this.successMsg = '';

    // Validación client-side: contraseñas coincidentes
    if (this.regPassword !== this.regConfirm) {
      this.errorMsg = 'Las contraseñas no coinciden.';
      return;
    }

    // NF1: mínimo 8 caracteres, letras y números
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
          nombre:   this.regNombre,
          username: this.regUsername,
          email:    this.regEmail,
          password: this.regPassword
        })
      });

      const resultado = await response.json();

      if (response.ok) {
        this.successMsg = resultado.mensaje;
        // Limpiar formulario y redirigir al login tras 2s
        this.regNombre = this.regUsername = this.regEmail =
          this.regPassword = this.regConfirm = '';
        setTimeout(() => {
          this.successMsg = '';
          this.mode = 'login';
        }, 2000);
      } else {
        this.errorMsg = resultado.mensaje || 'Ocurrió un error al registrarse.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // F4 — RECUPERAR CONTRASEÑA ("Olvidó su contraseña?")
  // NF2: el link tarda máximo 10 segundos en enviarse
  // NF3: el link tiene un límite de 30 minutos desde su envío
  // ──────────────────────────────────────────────────────────────────────────
  async solicitarRecuperacion(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg   = '';
    this.successMsg = '';
    this.loading    = true;

    try {
      const response = await fetch('http://localhost/sistema-ventas/recuperar.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.forgotEmail })
      });

      const resultado = await response.json();

      if (response.ok) {
        // F4: el sistema muestra un mensaje de confirmación
        this.successMsg = resultado.mensaje;
        this.forgotEmail = '';
      } else {
        this.errorMsg = resultado.mensaje || 'No se encontró una cuenta con ese correo.';
      }
    } catch {
      this.errorMsg = 'No se pudo conectar con el servidor backend.';
    } finally {
      this.loading = false;
    }
  }
}