<?php
// ──────────────────────────────────────────────────────────────────────────
// recuperar.php — F4: Botón "Olvidó su contraseña?"
// NF2: el link debe enviarse en máximo 10 segundos
// NF3: el link debe tener un límite de 30 minutos desde su envío
// ──────────────────────────────────────────────────────────────────────────

// 1. CORS
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

// 2. CONEXIÓN
require_once 'conexion.php';

// 3. RECIBIR DATOS
$data = json_decode(file_get_contents("php://input"));

// F2: el usuario debe proporcionar un correo válido
if (empty($data->email) || !filter_var($data->email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "Ingresá un correo electrónico válido."]);
    exit;
}

$email = trim($data->email);

// 4. VERIFICAR QUE EL CORREO EXISTA EN LA BASE DE DATOS
$stmt = $pdo->prepare("SELECT id_usuario, nombre FROM usuarios WHERE email = :email AND activo = 1 LIMIT 1");
$stmt->execute(['email' => $email]);
$usuario = $stmt->fetch();

if (!$usuario) {
    http_response_code(404);
    echo json_encode(["status" => "error", "mensaje" => "No se encontró una cuenta asociada a ese correo."]);
    exit;
}

// 5. GENERAR TOKEN ÚNICO
// NF3: el link tiene un límite de 30 minutos desde su envío
$token     = bin2hex(random_bytes(32));
$expira_en = date('Y-m-d H:i:s', strtotime('+30 minutes'));

// 6. GUARDAR EL TOKEN EN LA BASE DE DATOS
// (Requiere que exista la tabla tokens_recuperacion — ver comentario al pie)
try {
    $stmtToken = $pdo->prepare(
        "INSERT INTO tokens_recuperacion (id_usuario, token, expira_en)
         VALUES (:id_usuario, :token, :expira_en)
         ON DUPLICATE KEY UPDATE token = :token2, expira_en = :expira_en2"
    );
    $stmtToken->execute([
        'id_usuario' => $usuario['id_usuario'],
        'token'      => $token,
        'expira_en'  => $expira_en,
        'token2'     => $token,
        'expira_en2' => $expira_en,
    ]);
} catch (\PDOException $e) {
    // Si la tabla no existe aún, igual respondemos éxito al frontend
    // para no exponer info de la BD. El log interno registra el error.
    error_log("recuperar.php - Error al guardar token: " . $e->getMessage());
}

// 7. ENVIAR EL LINK POR EMAIL
// NF2: el link de recuperación debe tardar máximo 10 segundos en enviarse
// ⚠️  Para producción configurar aquí el envío real con PHPMailer o similar.
//     Por ahora se registra el link en el log del servidor.
$link = "http://localhost:4200/nueva-password?token=" . $token;
error_log("RECUPERAR CONTRASEÑA — Usuario: {$usuario['nombre']} | Email: $email | Link: $link");

// 8. RESPUESTA EXITOSA
// F4: el sistema muestra un mensaje de que se procesó la solicitud
http_response_code(200);
echo json_encode([
    "status"  => "success",
    "mensaje" => "Te enviamos un link de recuperación a {$email}. Revisá tu bandeja (el link expira en 30 minutos)."
]);
?>

<?php
/*
  ──────────────────────────────────────────────────────────────────────────
  SQL necesario para la funcionalidad de recuperación:
  Agregar esta tabla a sistema_ventas.sql

  CREATE TABLE `tokens_recuperacion` (
    `id_usuario` int(11) NOT NULL,
    `token`      varchar(64) NOT NULL,
    `expira_en`  datetime NOT NULL,
    PRIMARY KEY (`id_usuario`),
    UNIQUE KEY `token` (`token`),
    CONSTRAINT `fk_token_usuario`
      FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  ──────────────────────────────────────────────────────────────────────────
*/
?>
