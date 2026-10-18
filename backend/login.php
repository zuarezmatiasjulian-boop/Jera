<?php
// 1. CORS
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

// 2. CONEXION Y HELPERS
require_once 'conexion.php';
require_once 'auth_helper.php';

// 3. RECIBIR DATOS
$data = json_decode(file_get_contents("php://input"));

// La BD usa "correo" como campo de login (no "username")
if (empty($data->correo) || empty($data->contrasena)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "Faltan datos para el login."]);
    exit;
}

$correo    = trim($data->correo);
$contrasena = $data->contrasena;

// 4. BUSCAR USUARIO POR CORREO (Insensible a mayúsculas/minúsculas)
$stmt = $pdo->prepare(
    "SELECT id_usuario, nombre, apellido, correo, contrasena, rol
     FROM usuarios
     WHERE LOWER(correo) = LOWER(:correo)
     LIMIT 1"
);
$stmt->execute(['correo' => $correo]);
$usuario = $stmt->fetch();

// 5. VERIFICAR CONTRASENA
if ($usuario && password_verify($contrasena, $usuario['contrasena'])) {
    $token = generarTokenAuth((int)$usuario['id_usuario'], $usuario['correo'], $usuario['rol']);

    http_response_code(200);
    echo json_encode([
        "status"     => "success",
        "mensaje"    => "Login correcto",
        "token"      => $token,
        "id_usuario" => $usuario['id_usuario'],
        "nombre"     => $usuario['nombre'],
        "apellido"   => $usuario['apellido'],
        "correo"     => $usuario['correo'],
        "rol"        => $usuario['rol']
    ]);
} else {
    http_response_code(401);
    echo json_encode(["status" => "error", "mensaje" => "Correo o contrasena incorrectos."]);
}
?>
