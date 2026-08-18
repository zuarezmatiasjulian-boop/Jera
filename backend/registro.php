<?php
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

// 4. VALIDAR CAMPOS REQUERIDOS
// La BD requiere: nombre, apellido, correo, contrasena, telefono, cuil, direccion, ciudad
if (
    empty($data->nombre)    ||
    empty($data->apellido)  ||
    empty($data->correo)    ||
    empty($data->contrasena)||
    empty($data->telefono)  ||
    empty($data->cuil)      ||
    empty($data->direccion) ||
    empty($data->ciudad)
) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "Todos los campos son obligatorios."]);
    exit;
}

$nombre     = trim($data->nombre);
$apellido   = trim($data->apellido);
$correo     = trim($data->correo);
$contrasena = $data->contrasena;
$telefono   = trim($data->telefono);
$cuil       = trim($data->cuil);
$direccion  = trim($data->direccion);
$ciudad     = trim($data->ciudad);

// 5. VALIDAR FORMATO EMAIL
if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "El correo no tiene un formato valido."]);
    exit;
}

// 6. VALIDAR CONTRASENA — minimo 8 caracteres, letras y numeros
if (strlen($contrasena) < 8 || !preg_match('/[a-zA-Z]/', $contrasena) || !preg_match('/[0-9]/', $contrasena)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "mensaje" => "La contrasena debe tener al menos 8 caracteres, incluyendo letras y numeros."]);
    exit;
}

// 7. VERIFICAR QUE EL CORREO NO ESTE TOMADO
$stmtCheck = $pdo->prepare("SELECT id_usuario FROM usuarios WHERE correo = :correo LIMIT 1");
$stmtCheck->execute(['correo' => $correo]);
if ($stmtCheck->fetch()) {
    http_response_code(409);
    echo json_encode(["status" => "error", "mensaje" => "El correo ya esta registrado."]);
    exit;
}

// 8. ENCRIPTAR CONTRASENA E INSERTAR USUARIO
$hash = password_hash($contrasena, PASSWORD_DEFAULT);

$stmtInsert = $pdo->prepare(
    "INSERT INTO usuarios (nombre, apellido, correo, contrasena, telefono, cuil, direccion, ciudad, rol)
     VALUES (:nombre, :apellido, :correo, :contrasena, :telefono, :cuil, :direccion, :ciudad, 'Cliente')"
);
$stmtInsert->execute([
    'nombre'     => $nombre,
    'apellido'   => $apellido,
    'correo'     => $correo,
    'contrasena' => $hash,
    'telefono'   => $telefono,
    'cuil'       => $cuil,
    'direccion'  => $direccion,
    'ciudad'     => $ciudad,
]);

$nuevoId = $pdo->lastInsertId();

// 9. RESPUESTA EXITOSA
http_response_code(201);
echo json_encode([
    "status"     => "success",
    "mensaje"    => "Cuenta creada con exito. Ya podes iniciar sesion.",
    "id_usuario" => $nuevoId,
    "correo"     => $correo,
    "rol"        => "Cliente"
]);
?>
