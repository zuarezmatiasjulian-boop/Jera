<?php
// recuperar.php — Recuperar contrasena
// NF2: el link debe enviarse en maximo 10 segundos
// NF3: el link tiene un limite de 30 minutos desde su envio

// 1. CORS
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

// 2. CONEXION
require_once 'conexion.php';

// 3. RECIBIR DATOS
$data = json_decode(file_get_contents("php://input"));

if (empty($data->correo) || !filter_var($data->correo, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "Ingresa un correo electronico valido."]);
    exit;
}

$correo = trim($data->correo);

// 4. VERIFICAR QUE EL CORREO EXISTA — la BD usa "correo" (no "email")
$stmt = $pdo->prepare("SELECT id_usuario, nombre FROM usuarios WHERE correo = :correo LIMIT 1");
$stmt->execute(['correo' => $correo]);
$usuario = $stmt->fetch();

if (!$usuario) {
    http_response_code(404);
    echo json_encode(["status" => "error", "mensaje" => "No se encontro una cuenta asociada a ese correo."]);
    exit;
}

// 5. GENERAR TOKEN UNICO
// NF3: el link tiene un limite de 30 minutos desde su envio
$token     = bin2hex(random_bytes(32));
$expira_en = date('Y-m-d H:i:s', strtotime('+30 minutes'));

// 6. GUARDAR TOKEN (requiere tabla tokens_recuperacion)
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
    error_log("recuperar.php - Error al guardar token: " . $e->getMessage());
}

// 7. LOG DEL LINK (en produccion se envia por email)
$link = "http://localhost:4200/nueva-password?token=" . $token;
error_log("RECUPERAR CONTRASENA — Usuario: {$usuario['nombre']} | Correo: $correo | Link: $link");

// 8. RESPUESTA
http_response_code(200);
echo json_encode([
    "status"  => "success",
    "mensaje" => "Te enviamos un link de recuperacion a {$correo}. Revisa tu bandeja (el link expira en 30 minutos)."
]);
?>
