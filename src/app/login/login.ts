import { Component, OnInit, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class LoginComponent implements OnInit {

  // Modo actual: 'initial' | 'login' | 'register' | 'forgot'
  public mode: string = 'login';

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

  // ── ESTADO COMPARTIDO Y MODAL ──────────────────────────────────────────────
  public errorMsg:   string  = '';
  public successMsg: string  = '';
  public loading:    boolean = false;

  // Modal profesional de registro exitoso
  public showSuccessModal: boolean = false;
  public modalMessage:     string  = '';
  private registeredEmail: string  = '';

  constructor(
    private router: Router,
    private authService: AuthService,
    private ngZone: NgZone
  ) {}

  ngOnInit(): void {
    // Si el usuario ya está autenticado en sessionStorage, ingresar automáticamente
    if (this.authService.isLoggedIn()) {
      this.ngZone.run(() => {
        if (this.authService.isAdministrador()) {
          this.router.navigate(['/admin']);
        } else {
          this.router.navigate(['/']);
        }
      });
    }
  }

  // ── Navegación ────────────────────────────────────────────────────────────
  volverAlInicio(): void {
    this.router.navigate(['/']);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  get loginComplete(): boolean {
    return this.loginCorreo.trim() !== '' && this.loginPassword.trim() !== '';
  }

  private isEmailValido(correo: string): boolean {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return emailRegex.test(correo.trim());
  }

  private isPasswordSegura(pass: string): boolean {
    return (
      pass.length >= 8 &&
      /[a-zA-Z]/.test(pass) &&
      /[0-9]/.test(pass)
    );
  }

  // Petición HTTP a través del proxy de Angular (/backend)
  private async fastPost(urlPath: string, bodyObj: any): Promise<Response> {
    const options: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj)
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`/backend/${urlPath}`, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  changeMode(newMode: string): void {
    this.mode       = newMode;
    this.errorMsg   = '';
    this.successMsg = '';
  }

  closeSuccessModal(): void {
    this.showSuccessModal = false;
    if (this.registeredEmail) {
      this.loginCorreo = this.registeredEmail;
    }
    this.mode = 'login';
  }

  // ── E2 — INICIAR SESION ───────────────────────────────────────────────────
  async iniciarSesion(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg = '';
    this.loading  = true;

    let responseOk = false;
    let resultado: any = null;

    try {
      const response = await this.fastPost('login.php', {
        correo:    this.loginCorreo.trim(),
        contrasena: this.loginPassword
      });

      responseOk = response.ok;
      try {
        resultado = await response.json();
      } catch {
        resultado = { mensaje: 'Respuesta inválida del servidor.' };
      }

      if (responseOk && resultado) {
        // Almacenar la sesión usando AuthService
        this.authService.setSession({
          id_usuario: resultado.id_usuario,
          nombre:     resultado.nombre,
          apellido:   resultado.apellido,
          correo:     resultado.correo,
          rol:        resultado.rol,
          username:   resultado.nombre || resultado.correo,
          token:      resultado.token
        });

        // Redirección condicionada según el rol del usuario asegurando el contexto de NgZone
        this.ngZone.run(() => {
          if (resultado.rol === 'Administrador') {
            this.router.navigate(['/admin']);
          } else {
            this.router.navigate(['/']);
          }
        });
      } else {
        this.errorMsg = resultado?.mensaje || 'Correo o contraseña incorrectos.';
      }
    } catch (err) {
      console.error('Error al conectar:', err);
      this.errorMsg = 'No se pudo establecer conexión con el servidor. Comprueba que Apache y MySQL estén iniciados en XAMPP.';
    } finally {
      this.loading = false;
    }
  }

  // ── E1 — REGISTRO ─────────────────────────────────────────────────────────
  async registrarUsuario(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg   = '';
    this.successMsg = '';

    if (!this.isEmailValido(this.regCorreo)) {
      this.errorMsg = 'El correo electrónico no tiene un formato válido.';
      return;
    }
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
      const response = await this.fastPost('registro.php', {
        nombre:    this.regNombre,
        apellido:  this.regApellido,
        correo:    this.regCorreo,
        contrasena: this.regPassword,
        telefono:  this.regTelefono,
        cuil:      this.regCuil,
        direccion: this.regDireccion,
        ciudad:    this.regCiudad
      });

      let resultado: any = {};
      try {
        resultado = await response.json();
      } catch {
        resultado = { mensaje: 'Respuesta inválida del servidor.' };
      }

      if (response.ok) {
        const emailRegistrado = this.regCorreo;
        this.regNombre = this.regApellido = this.regCorreo = this.regPassword =
          this.regConfirm = this.regTelefono = this.regCuil =
          this.regDireccion = this.regCiudad = '';

        // Redirección instantánea al Login con mensaje de éxito de Usuario registrado con éxito
        this.loginCorreo = emailRegistrado;
        this.successMsg = 'Usuario registrado con éxito. Inicia sesión a continuación.';
        this.mode = 'login';
      } else {
        this.errorMsg = resultado.mensaje || 'Ocurrió un error al registrarse.';
      }
    } catch (err) {
      console.error('Error al conectar:', err);
      this.errorMsg = 'No se pudo establecer conexión con el servidor. Comprueba que Apache y MySQL estén iniciados en XAMPP.';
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

    const email = this.forgotCorreo.trim();
    const payload = { email, correo: email };

    // Lista de URLs prioritarias coincidentes con la ubicación en XAMPP y el proxy
    const endpoints = [
      '/backend/forgot-password.php',
      'http://localhost/jera/backend/forgot-password.php',
      '/backend/api/forgot-password.php',
      'http://localhost/jera/backend/api/forgot-password.php',
      '/api/forgot-password.php',
      'http://localhost/jera/api/forgot-password.php'
    ];

    let response: Response | null = null;
    let lastError: any = null;
    let urlUsada = '';

    for (const url of endpoints) {
      try {
        console.log(`[Recuperar Contraseña] Enviando POST a: ${url}`, payload);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.status === 404) {
          console.warn(`[Recuperar Contraseña] 404 Not Found en ${url}. Probando siguiente ruta...`);
          continue;
        }

        response = res;
        urlUsada = url;
        break;
      } catch (err: any) {
        lastError = err;
        console.warn(`[Recuperar Contraseña] Error al intentar conectar con ${url}:`, err);
      }
    }

    if (!response) {
      console.error('[Recuperar Contraseña] No se pudo conectar a ningún endpoint de backend. Último error:', lastError);
      this.errorMsg = `No se pudo conectar con el servidor backend (${lastError?.message || 'Error de conexión / CORS'}). Verifica la consola (F12) y la pestaña Network.`;
      this.loading = false;
      return;
    }

    try {
      const resultado = await response.json();
      console.log(`[Recuperar Contraseña] Respuesta recibida de ${urlUsada} [HTTP ${response.status}]:`, resultado);

      if (response.ok && (resultado.success || resultado.status === 'success')) {
        this.successMsg = resultado.message || resultado.mensaje || 'Enlace enviado a tu correo electrónico.';
        if (resultado.reset_link) {
          console.log('[Helados Jera] Enlace de recuperación generado:', resultado.reset_link);
        }
        this.forgotCorreo = '';
      } else {
        if (response.status >= 500) {
          console.error(`[Recuperar Contraseña] Error 500 en el servidor [${urlUsada}]:`, resultado);
          this.errorMsg = `Error en el servidor (status 500): ${resultado.message || resultado.mensaje || 'Revisa logs de Apache / MySQL'}`;
        } else {
          this.errorMsg = resultado.message || resultado.mensaje || 'No se encontró una cuenta con ese correo.';
        }
      }
    } catch (parseErr) {
      console.error(`[Recuperar Contraseña] Error al parsear JSON desde ${urlUsada} [HTTP ${response.status}]:`, parseErr);
      this.errorMsg = `Respuesta no válida del servidor (HTTP ${response.status}). Revisa la consola y pestaña Network.`;
    } finally {
      this.loading = false;
    }
  }
}
