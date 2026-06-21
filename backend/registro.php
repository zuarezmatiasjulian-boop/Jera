<?php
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

// 4. VALIDAR CAMPOS REQUERIDOS
if (
    empty($data->nombre)    ||
    empty($data->username)  ||
    empty($data->email)     ||
    empty($data->password)
) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "Todos los campos son obligatorios."]);
    exit;
}

$nombre   = trim($data->nombre);
$username = trim($data->username);
$email    = trim($data->email);
$password = $data->password;

// 5. VALIDAR FORMATO EMAIL
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "El email no tiene un formato válido."]);
    exit;
}

// 6. VALIDAR CONTRASEÑA — NF1: mínimo 8 caracteres, incluyendo letras y números
if (strlen($password) < 8) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "La contraseña debe tener al menos 8 caracteres."]);
    exit;
}
if (!preg_match('/[a-zA-Z]/', $password) || !preg_match('/[0-9]/', $password)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "La contraseña debe incluir letras y números."]);
    exit;
}

// 7. VERIFICAR QUE EMAIL Y USERNAME NO ESTÉN TOMADOS
$stmtCheck = $pdo->prepare("SELECT id_usuario FROM usuarios WHERE email = :email OR username = :username LIMIT 1");
$stmtCheck->execute(['email' => $email, 'username' => $username]);
$existe = $stmtCheck->fetch();

if ($existe) {
    http_response_code(409); // Conflict
    echo json_encode(["status" => "error", "mensaje" => "El email o nombre de usuario ya está registrado."]);
    exit;
}

// 8. ENCRIPTAR CONTRASEÑA E INSERTAR USUARIO
$passwordHash = password_hash($password, PASSWORD_DEFAULT);

$stmtInsert = $pdo->prepare(
    "INSERT INTO usuarios (nombre, email, username, password_hash, activo)
     VALUES (:nombre, :email, :username, :password_hash, 1)"
);
$stmtInsert->execute([
    'nombre'        => $nombre,
    'email'         => $email,
    'username'      => $username,
    'password_hash' => $passwordHash
]);

$nuevoId = $pdo->lastInsertId();

// 9. ASIGNAR ROL POR DEFECTO (id_rol = 1 = "vendedor" o el que exista)
// Si no hay roles creados aún, omitimos este paso silenciosamente
try {
    $stmtRol = $pdo->prepare("INSERT INTO usuarios_roles (id_usuario, id_rol) VALUES (:id_usuario, 1)");
    $stmtRol->execute(['id_usuario' => $nuevoId]);
} catch (\PDOException $e) {
    // El rol 1 podría no existir; no bloqueamos el registro por eso
}

// 10. RESPUESTA EXITOSA
http_response_code(201);
echo json_encode([
    "status"     => "success",
    "mensaje"    => "¡Cuenta creada con éxito! Ya podés iniciar sesión.",
    "id_usuario" => $nuevoId,
    "username"   => $username
]);
?>
