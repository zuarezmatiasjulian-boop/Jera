<?php
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception;

// 1. Permisos CORS en PHP
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}

header("Content-Type: application/json; charset=UTF-8");

// 2. Cargar PHPMailer
$possiblePhpMailerDirs = [
    __DIR__ . '/PHPMailer',
    __DIR__ . '/../PHPMailer',
    __DIR__ . '/../backend/PHPMailer',
    'C:/xampp/htdocs/jera/backend/PHPMailer',
    'C:/Users/sebas/proyectos/Jera/backend/PHPMailer'
];

$phpMailerPath = null;
foreach ($possiblePhpMailerDirs as $dir) {
    if (file_exists($dir . '/PHPMailer.php')) {
        $phpMailerPath = $dir;
        break;
    }
}

if (!$phpMailerPath) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error"   => "Librería PHPMailer no encontrada.",
        "message" => "No se encontró la librería PHPMailer en el servidor."
    ]);
    exit;
}

require_once $phpMailerPath . '/Exception.php';
require_once $phpMailerPath . '/PHPMailer.php';
require_once $phpMailerPath . '/SMTP.php';

// 3. Conexión dinámica a la base de datos
$possibleConexions = [
    __DIR__ . '/conexion.php',
    __DIR__ . '/../conexion.php',
    __DIR__ . '/../backend/conexion.php',
    'C:/xampp/htdocs/jera/backend/conexion.php'
];

$conexionPath = null;
foreach ($possibleConexions as $path) {
    if (file_exists($path)) {
        $conexionPath = $path;
        break;
    }
}

if (!$conexionPath) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error"   => "Archivo de conexión no encontrado.",
        "message" => "Error interno: no se encontró archivo conexion.php."
    ]);
    exit;
}

require_once $conexionPath;

// 4. Recibir datos (JSON o $_POST)
$rawInput = file_get_contents("php://input");
$data = json_decode($rawInput, true);
if (!is_array($data)) {
    $data = $_POST;
}

$email = trim($data['email'] ?? $data['correo'] ?? '');

if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode([
        "success" => false,
        "error"   => "Email inválido",
        "message" => "Debes ingresar un correo electrónico válido."
    ]);
    exit;
}

try {
    // 5. Verificar si el usuario existe en la tabla usuarios
    $stmt = $pdo->prepare("SELECT id_usuario, nombre, correo FROM usuarios WHERE LOWER(correo) = LOWER(:email) LIMIT 1");
    $stmt->execute(['email' => $email]);
    $usuario = $stmt->fetch();

    if (!$usuario) {
        http_response_code(404);
        echo json_encode([
            "success" => false,
            "error"   => "Usuario no encontrado",
            "message" => "No se encontró ningún usuario con ese correo electrónico."
        ]);
        exit;
    }

    $correoReal = $usuario['correo'];
    $nombreUsuario = !empty($usuario['nombre']) ? $usuario['nombre'] : 'Cliente';

    // 6. Generar token seguro único
    $token = bin2hex(random_bytes(32));

    // 7. Guardar en password_resets (id, email, token, created_at)
    $stmtClean = $pdo->prepare("DELETE FROM password_resets WHERE LOWER(email) = LOWER(:email)");
    $stmtClean->execute(['email' => $correoReal]);

    $stmtInsert = $pdo->prepare("INSERT INTO password_resets (email, token, created_at) VALUES (:email, :token, NOW())");
    $stmtInsert->execute(['email' => $correoReal, 'token' => $token]);

    // 8. Enlace de restablecimiento
    $resetUrl = "http://localhost:4200/reset-password?token=" . urlencode($token) . "&email=" . urlencode($correoReal);

    // 9. Construcción del cuerpo del mensaje en HTML institucional (sin mostrar la URL cruda en texto plano para evitar filtros antispam)
    $htmlBody = '
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Recuperación de Contraseña - Helados Jera</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f4f0; font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif; color: #3d2b1f;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f7f4f0; padding: 40px 15px;">
    <tr>
      <td align="center">
        <!-- Tarjeta Principal Institucional -->
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; border: 1px solid #ebd9c8; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
          
          <!-- Encabezado Institucional -->
          <tr>
            <td style="background-color: #3d2b1f; padding: 32px 30px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 26px; font-weight: 700; letter-spacing: 0.5px;">Helados Jera</h1>
              <p style="margin: 6px 0 0; color: #d4a96a; font-size: 13px; font-weight: 500; text-transform: uppercase; letter-spacing: 1px;">Notificación de Seguridad</p>
            </td>
          </tr>

          <!-- Contenido Principal -->
          <tr>
            <td style="padding: 36px 32px 32px;">
              <h2 style="margin: 0 0 16px; color: #3d2b1f; font-size: 20px; font-weight: 700;">Restablecimiento de Contraseña</h2>
              <p style="margin: 0 0 14px; font-size: 15px; line-height: 1.6; color: #4a4a4a;">
                Estimado/a <strong>' . htmlspecialchars($nombreUsuario) . '</strong>:
              </p>
              <p style="margin: 0 0 28px; font-size: 15px; line-height: 1.6; color: #4a4a4a;">
                Hemos recibido una solicitud para crear una nueva contraseña para tu cuenta de Helados Jera. Para continuar de forma segura con el restablecimiento, presiona el siguiente botón:
              </p>

              <!-- Botón de Acción Principal -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 30px;">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: #c69c6d;">
                    <a href="' . $resetUrl . '" target="_blank" style="display: inline-block; padding: 14px 38px; font-size: 15px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 8px; background-color: #c69c6d; letter-spacing: 0.5px;">
                      Restablecer Contraseña
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Bloque informativo de seguridad y caducidad -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #faf6f0; border-left: 4px solid #c69c6d; border-radius: 4px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 12px 16px; font-size: 13px; color: #7a6252; line-height: 1.5;">
                    <strong>Seguridad:</strong> Este enlace tiene una validez de <strong>30 minutos</strong> y es de un único uso.
                  </td>
                </tr>
              </table>

              <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #777777;">
                Si tú no has solicitado este restablecimiento, puedes desestimar este mensaje; tu cuenta continúa segura y no se realizarán modificaciones.
              </p>
            </td>
          </tr>

          <!-- Pie de Página Institucional -->
          <tr>
            <td style="background-color: #fcfbfa; padding: 22px 30px; text-align: center; border-top: 1px solid #ebd9c8;">
              <p style="margin: 0 0 4px; font-size: 12px; color: #8c786a; font-weight: 600;">
                Helados Jera — Seguridad y Autenticación
              </p>
              <p style="margin: 0; font-size: 11px; color: #b5a499;">
                Este es un mensaje automático de seguridad. Por favor no respondas a este correo.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
';

    // 10. Envío mediante PHPMailer con SMTP de Gmail optimizado anti-SPAM
    $mail = new PHPMailer(true);

    try {
        // Configuración de servidor SMTP
        $mail->isSMTP();
        $mail->Host       = 'smtp.gmail.com';
        $mail->SMTPAuth   = true;
        $mail->Username   = 'sebastian.zapata9355@gmail.com';
        $mail->Password   = 'vcge tbzr fitr mcbv';
        $mail->SMTPSecure = 'tls';
        $mail->Port       = 587;

        // Encabezados requeridos y codificación
        $mail->CharSet = 'UTF-8';

        // Opciones SSL para compatibilidad con entornos locales XAMPP
        $mail->SMTPOptions = [
            'ssl' => [
                'verify_peer'       => false,
                'verify_peer_name'  => false,
                'allow_self_signed' => true
            ]
        ];

        // Remitente, Reply-To y Destinatario
        $mail->setFrom('sebastian.zapata9355@gmail.com', 'Helados Jera');
        $mail->addReplyTo('sebastian.zapata9355@gmail.com', 'Helados Jera');
        $mail->addAddress($correoReal);

        // Formato y Versión Alternativa de Texto Plano
        $mail->isHTML(true);
        $mail->Subject = 'Recuperación de Contraseña - Helados Jera';
        $mail->Body    = $htmlBody;
        $mail->AltBody = "Hola. Para restablecer tu contraseña ingresa al siguiente enlace: http://localhost:4200/reset-password?token={$token}&email={$correoReal}";

        $mail->send();
        error_log("[Helados Jera] Correo de recuperación enviado con éxito a {$correoReal}");

        // Respuesta JSON de éxito
        http_response_code(200);
        echo json_encode([
            "success"    => true,
            "message"    => "Enlace enviado",
            "reset_link" => $resetUrl
        ]);

    } catch (Exception $e) {
        error_log("[Helados Jera] Error al enviar correo con PHPMailer: " . $mail->ErrorInfo);
        http_response_code(500);
        echo json_encode([
            "success" => false,
            "error"   => $mail->ErrorInfo,
            "message" => "No se pudo enviar el correo: " . $mail->ErrorInfo
        ]);
        exit;
    }

} catch (\PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error"   => $e->getMessage(),
        "message" => "Error de base de datos: " . $e->getMessage()
    ]);
}
?>
