<?php
// Permisos CORS en PHP (especificados para evitar bloqueo en navegadores)
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}

header("Content-Type: application/json; charset=UTF-8");

// Conexión dinámica a la base de datos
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
    echo json_encode(["success" => false, "message" => "Error interno: no se encontró archivo conexion.php."]);
    exit;
}

require_once $conexionPath;

// Recibir datos (JSON o $_POST)
$rawInput = file_get_contents("php://input");
$data = json_decode($rawInput, true);
if (!is_array($data)) {
    $data = $_POST;
}

$email       = trim($data['email'] ?? $data['correo'] ?? '');
$token       = trim($data['token'] ?? '');
$newPassword = $data['new_password'] ?? $data['contrasena'] ?? $data['password'] ?? '';

if (empty($email) || empty($token) || empty($newPassword)) {
    http_response_code(400);
    echo json_encode([
        "success" => false,
        "message" => "Todos los campos son obligatorios (email, token y nueva contraseña)."
    ]);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode([
        "success" => false,
        "message" => "El formato del correo electrónico no es válido."
    ]);
    exit;
}

if (strlen($newPassword) < 8 || !preg_match('/[a-zA-Z]/', $newPassword) || !preg_match('/[0-9]/', $newPassword)) {
    http_response_code(400);
    echo json_encode([
        "success" => false,
        "message" => "La contraseña debe tener al menos 8 caracteres e incluir letras y números."
    ]);
    exit;
}

try {
    // 1. Validar token en password_resets y calcular antigüedad usando TIMESTAMPDIFF en MySQL para evitar desajustes de zona horaria
    $stmt = $pdo->prepare(
        "SELECT id, email, token, created_at,
                TIMESTAMPDIFF(SECOND, created_at, NOW()) AS segundos_transcurridos
         FROM password_resets 
         WHERE LOWER(email) = LOWER(:email) AND token = :token 
         ORDER BY id DESC 
         LIMIT 1"
    );
    $stmt->execute(['email' => $email, 'token' => $token]);
    $resetRecord = $stmt->fetch();

    if (!$resetRecord) {
        http_response_code(400);
        echo json_encode([
            "success" => false,
            "message" => "El enlace de recuperación es inválido o no existe."
        ]);
        exit;
    }

    // 2. Validar que no tenga más de 30 minutos (1800 segundos) de antigüedad
    $segundos = isset($resetRecord['segundos_transcurridos'])
        ? (int)$resetRecord['segundos_transcurridos']
        : 0;

    if ($segundos > (30 * 60)) {
        $stmtDel = $pdo->prepare("DELETE FROM password_resets WHERE id = :id");
        $stmtDel->execute(['id' => $resetRecord['id']]);

        http_response_code(400);
        echo json_encode([
            "success" => false,
            "message" => "El enlace de recuperación ha expirado (más de 30 minutos). Solicita uno nuevo."
        ]);
        exit;
    }

    // 3. Verificar que el usuario exista en usuarios
    $stmtUser = $pdo->prepare("SELECT id_usuario, correo FROM usuarios WHERE LOWER(correo) = LOWER(:email) LIMIT 1");
    $stmtUser->execute(['email' => $email]);
    $usuario = $stmtUser->fetch();

    if (!$usuario) {
        http_response_code(404);
        echo json_encode([
            "success" => false,
            "message" => "No se encontró ningún usuario con ese correo."
        ]);
        exit;
    }

    // 4. Actualizar contraseña en usuarios con password_hash
    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $stmtUpdate = $pdo->prepare("UPDATE usuarios SET contrasena = :contrasena WHERE LOWER(correo) = LOWER(:email)");
    $stmtUpdate->execute(['contrasena' => $hash, 'email' => $usuario['correo']]);

    // 5. Borrar de password_resets
    $stmtDelete = $pdo->prepare("DELETE FROM password_resets WHERE LOWER(email) = LOWER(:email)");
    $stmtDelete->execute(['email' => $usuario['correo']]);

    http_response_code(200);
    echo json_encode([
        "success" => true,
        "message" => "Contraseña restablecida con éxito. Ya puedes iniciar sesión con tu nueva contraseña."
    ]);

} catch (\PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "message" => "Error de base de datos: " . $e->getMessage()
    ]);
}
?>
