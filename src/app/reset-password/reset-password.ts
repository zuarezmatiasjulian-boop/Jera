import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrls: ['./reset-password.css']
})
export class ResetPasswordComponent implements OnInit {

  public email: string = '';
  public token: string = '';
  public newPassword: string = '';
  public confirmPassword: string = '';

  public showPassword: boolean = false;
  public showConfirm: boolean = false;

  public loading: boolean = false;
  public errorMsg: string = '';
  public successMsg: string = '';
  public isCompleted: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Extraer token y email de los queryParams
    this.route.queryParamMap.subscribe(params => {
      this.token = (params.get('token') || '').trim();
      this.email = (params.get('email') || '').trim();

      if (!this.token || !this.email) {
        this.errorMsg = 'El enlace de recuperación es incompleto o no contiene los parámetros necesarios.';
      }
    });
  }

  get isValidForm(): boolean {
    return (
      this.newPassword.trim().length >= 8 &&
      this.confirmPassword.trim().length >= 8 &&
      this.newPassword === this.confirmPassword &&
      /[a-zA-Z]/.test(this.newPassword) &&
      /[0-9]/.test(this.newPassword)
    );
  }

  async restablecerContrasena(event: Event): Promise<void> {
    event.preventDefault();

    this.errorMsg   = '';
    this.successMsg = '';

    if (!this.token || !this.email) {
      this.errorMsg = 'Faltan parámetros de seguridad en el enlace (token o correo).';
      return;
    }

    if (!this.newPassword || !this.confirmPassword) {
      this.errorMsg = 'Por favor completa todos los campos.';
      return;
    }

    if (this.newPassword.length < 8) {
      this.errorMsg = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }

    if (!/[a-zA-Z]/.test(this.newPassword) || !/[0-9]/.test(this.newPassword)) {
      this.errorMsg = 'La contraseña debe incluir tanto letras como números.';
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.errorMsg = 'Las contraseñas no coinciden. Verifícalas.';
      return;
    }

    this.loading = true;

    const payload = {
      email: this.email,
      token: this.token,
      new_password: this.newPassword
    };

    const endpoints = [
      '/backend/reset-password.php',
      'http://localhost/jera/backend/reset-password.php',
      '/backend/api/reset-password.php',
      'http://localhost/jera/backend/api/reset-password.php',
      '/api/reset-password.php',
      'http://localhost/jera/api/reset-password.php'
    ];

    let response: Response | null = null;
    let lastError: any = null;
    let urlUsada = '';

    for (const url of endpoints) {
      try {
        console.log(`[Reset Password] Enviando POST a: ${url}`);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.status === 404) {
          console.warn(`[Reset Password] 404 Not Found en ${url}. Probando siguiente ruta...`);
          continue;
        }

        response = res;
        urlUsada = url;
        break;
      } catch (err: any) {
        lastError = err;
        console.warn(`[Reset Password] Error al conectar con ${url}:`, err);
      }
    }

    if (!response) {
      console.error('[Reset Password] No se pudo conectar a ningún endpoint de backend. Último error:', lastError);
      this.errorMsg = `No se pudo conectar con el servidor backend (${lastError?.message || 'Error de conexión / CORS'}). Verifica la consola del navegador.`;
      this.loading = false;
      return;
    }

    try {
      const data = await response.json();
      console.log(`[Reset Password] Respuesta recibida de ${urlUsada} [HTTP ${response.status}]:`, data);

      if (response.ok && data.success) {
        this.isCompleted = true;
        this.successMsg = data.message || '¡Tu contraseña ha sido restablecida exitosamente!';
      } else {
        if (response.status >= 500) {
          console.error(`[Reset Password] Error 500 en el servidor [${urlUsada}]:`, data);
          this.errorMsg = `Error en el servidor (status 500): ${data.message || 'Revisa los logs de Apache / MySQL'}`;
        } else {
          this.errorMsg = data.message || 'No se pudo restablecer la contraseña. El enlace puede haber expirado.';
        }
      }
    } catch (parseErr) {
      console.error(`[Reset Password] Error al parsear JSON desde ${urlUsada} [HTTP ${response.status}]:`, parseErr);
      this.errorMsg = `Respuesta no válida del servidor (HTTP ${response.status}). Revisa la consola y pestaña Network.`;
    } finally {
      this.loading = false;
    }
  }

  volverAlInicio(): void {
    this.router.navigate(['/']);
  }

  irAlLogin(): void {
    this.router.navigate(['/login']);
  }
}
