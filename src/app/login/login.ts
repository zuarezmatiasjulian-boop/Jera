import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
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
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    // Si el usuario ya está autenticado en sessionStorage, ingresar automáticamente
    if (this.authService.isLoggedIn()) {
      if (this.authService.isAdministrador()) {
        this.router.navigate(['/admin']);
      } else {
        this.router.navigate(['/']);
      }
    }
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

  // Petición HTTP optimizada y veloz con fallback inmediato entre localhost y 127.0.0.1
  private async fastPost(urlPath: string, bodyObj: any): Promise<Response> {
    const options: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj)
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`http://localhost/sistema-ventas/${urlPath}`, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      return res;
    } catch {
      const controllerAlt = new AbortController();
      const timeoutIdAlt = setTimeout(() => controllerAlt.abort(), 2500);
      const resAlt = await fetch(`http://127.0.0.1/sistema-ventas/${urlPath}`, { ...options, signal: controllerAlt.signal });
      clearTimeout(timeoutIdAlt);
      return resAlt;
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
    } catch (err) {
      console.error('Error al conectar:', err);
      this.errorMsg = 'No se pudo establecer conexión con el servidor. Comprueba que Apache y MySQL estén iniciados en XAMPP.';
      this.loading = false;
      return;
    }

    this.loading = false;

    if (responseOk && resultado) {
      // Almacenar la sesión usando AuthService
      this.authService.setSession({
        id_usuario: resultado.id_usuario,
        nombre:     resultado.nombre,
        apellido:   resultado.apellido,
        correo:     resultado.correo,
        rol:        resultado.rol,
        username:   resultado.nombre || resultado.correo
      });

      // Redirección condicionada según el rol del usuario
      if (resultado.rol === 'Administrador') {
        this.router.navigate(['/admin']);
      } else {
        this.router.navigate(['/']);
      }
    } else {
      this.errorMsg = resultado?.mensaje || 'Correo o contraseña incorrectos.';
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
      this.errorMsg = 'No se pudo establecer conexión con el servidor (http://localhost/sistema-ventas/). Comprueba que Apache y MySQL estén iniciados en XAMPP.';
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
