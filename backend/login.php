<?php
// 1. CORS
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

// 2. CONEXION Y HELPERS
require_once 'conexion.php';
require_once 'auth_helper.php';

// 3. RECIBIR DATOS (JSON o POST)
$rawInput = file_get_contents("php://input");
if (empty($rawInput) && php_sapi_name() === 'cli') {
    $rawInput = file_get_contents("php://stdin");
}
$data = json_decode($rawInput);

$correo = '';
$contrasena = '';
$rolRequerido = null;

if ($data && is_object($data)) {
    $correo       = isset($data->correo) ? trim((string)$data->correo) : '';
    $contrasena   = isset($data->contrasena) ? (string)$data->contrasena : '';
    $rolRequerido = $data->rol_requerido ?? $data->rol_esperado ?? $data->rol ?? null;
} elseif (!empty($_POST)) {
    $correo       = isset($_POST['correo']) ? trim((string)$_POST['correo']) : '';
    $contrasena   = isset($_POST['contrasena']) ? (string)$_POST['contrasena'] : '';
    $rolRequerido = $_POST['rol_requerido'] ?? $_POST['rol_esperado'] ?? $_POST['rol'] ?? null;
}

// Validar campos obligatorios
if (empty($correo) && empty($contrasena)) {
    http_response_code(400);
    echo json_encode([
        "status"  => "error",
        "codigo"  => "DATOS_INCOMPLETOS",
        "mensaje" => "Debes ingresar tu correo electrónico y tu contraseña."
    ]);
    exit;
}

if (empty($correo)) {
    http_response_code(400);
    echo json_encode([
        "status"  => "error",
        "codigo"  => "CORREO_REQUERIDO",
        "mensaje" => "El campo de correo electrónico es obligatorio."
    ]);
    exit;
}

if (empty($contrasena)) {
    http_response_code(400);
    echo json_encode([
        "status"  => "error",
        "codigo"  => "CONTRASENA_REQUERIDA",
        "mensaje" => "El campo de contraseña es obligatorio."
    ]);
    exit;
}

// 4. BUSCAR USUARIO POR CORREO (Insensible a mayúsculas/minúsculas)
$stmt = $pdo->prepare(
    "SELECT id_usuario, nombre, apellido, correo, contrasena, rol
     FROM usuarios
     WHERE LOWER(correo) = LOWER(:correo)
     LIMIT 1"
);
$stmt->execute(['correo' => $correo]);
$usuario = $stmt->fetch();

// ERROR DETALLADO 1: Usuario no encontrado
if (!$usuario) {
    http_response_code(404);
    echo json_encode([
        "status"  => "error",
        "codigo"  => "USUARIO_NO_ENCONTRADO",
        "mensaje" => "Usuario no encontrado: No existe ninguna cuenta registrada con el correo '$correo'."
    ]);
    exit;
}

// 5. VERIFICAR CONTRASEÑA CON password_verify (Bcrypt)
$claveValida = password_verify($contrasena, $usuario['contrasena']);

// ERROR DETALLADO 2: Contraseña incorrecta (con diagnóstico si está en texto plano o MD5)
if (!$claveValida) {
    $esTextoPlano = ($usuario['contrasena'] === $contrasena);
    $esMd5        = (strtolower($usuario['contrasena']) === md5($contrasena));

    $detalles = [
        "es_texto_plano" => $esTextoPlano,
        "es_md5"         => $esMd5
    ];

    if ($esTextoPlano) {
        $mensajeError = "Contraseña incorrecta: La contraseña en la base de datos está guardada en TEXTO PLANO ('{$usuario['contrasena']}'). El script de inicio de sesión utiliza password_verify(), que requiere un hash BCRYPT generado con password_hash(). Ejecuta la consulta SQL de actualización en phpMyAdmin.";
    } elseif ($esMd5) {
        $mensajeError = "Contraseña incorrecta: La contraseña en la base de datos fue encriptada con MD5 en lugar de BCRYPT (password_hash). password_verify() no es compatible con MD5.";
    } else {
        $mensajeError = "Contraseña incorrecta: La contraseña ingresada no coincide con el registro del usuario.";
    }

    http_response_code(401);
    echo json_encode([
        "status"   => "error",
        "codigo"   => "CONTRASENA_INCORRECTA",
        "mensaje"  => $mensajeError,
        "detalles" => $detalles
    ]);
    exit;
}

// ERROR DETALLADO 3: Rol no autorizado
$rolesValidos = ['Administrador', 'Cliente'];

if (empty($usuario['rol']) || !in_array($usuario['rol'], $rolesValidos)) {
    http_response_code(403);
    echo json_encode([
        "status"     => "error",
        "codigo"     => "ROL_NO_AUTORIZADO",
        "mensaje"    => "Rol no autorizado: Tu cuenta no tiene asignado un rol válido en el sistema ('" . ($usuario['rol'] ?? 'sin rol') . "'). Contacta al administrador.",
        "rol_actual" => $usuario['rol'] ?? null
    ]);
    exit;
}

// Si la petición solicita explícitamente un rol determinado (ej: Administrador)
if (!empty($rolRequerido) && strcasecmp($usuario['rol'], $rolRequerido) !== 0) {
    http_response_code(403);
    echo json_encode([
        "status"        => "error",
        "codigo"        => "ROL_NO_AUTORIZADO",
        "mensaje"       => "Rol no autorizado: Se requieren permisos de '$rolRequerido', pero tu cuenta tiene asignado el rol '{$usuario['rol']}'.",
        "rol_actual"    => $usuario['rol'],
        "rol_requerido" => $rolRequerido
    ]);
    exit;
}

// 6. LOGIN EXITOSO — Generar token JWT y responder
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
?>
