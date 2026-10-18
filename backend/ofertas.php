<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once 'conexion.php';
require_once 'verificar_rol.php';
require_once 'auth_helper.php';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        obtenerOfertas($pdo);
        break;
    case 'POST':
        crearOferta($pdo);
        break;
    case 'PUT':
        actualizarOferta($pdo);
        break;
    case 'DELETE':
        eliminarOferta($pdo);
        break;
    default:
        http_response_code(405);
        echo json_encode(["status" => "error", "mensaje" => "Método no permitido"]);
        break;
}

function obtenerOfertas($pdo) {
    try {
        $usuarioAutenticado = verificarUsuarioAutenticado($pdo);
        $estaAutenticado    = ($usuarioAutenticado !== null);
        $colPrecioProd      = $estaAutenticado ? "p.precio as producto_precio" : "NULL as producto_precio";

        if (isset($_GET['id_oferta'])) {
            $stmt = $pdo->prepare("SELECT * FROM ofertas WHERE id_oferta = :id");
            $stmt->execute(['id' => $_GET['id_oferta']]);
            $oferta = $stmt->fetch();
            echo json_encode(["status" => "success", "data" => $oferta]);
        } else {
            $stmt = $pdo->query("SELECT o.*, p.nombre as producto_nombre, $colPrecioProd FROM ofertas o LEFT JOIN productos p ON o.id_producto = p.id_producto ORDER BY o.id_oferta DESC");
            $ofertas = $stmt->fetchAll();
            if (!$estaAutenticado) {
                foreach ($ofertas as &$of) {
                    $of['producto_precio'] = null;
                }
                unset($of);
            }
            echo json_encode(["status" => "success", "data" => $ofertas]);
        }
    } catch (\PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al obtener ofertas: " . $e->getMessage()]);
    }
}

function crearOferta($pdo) {
    $input = json_decode(file_get_contents('php_input'), true) ?? $_POST;
    if (empty($input)) {
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
    }

    $idUsuario = $input['id_usuario'] ?? $_GET['id_usuario'] ?? null;
    verificarRolAdmin($pdo, $idUsuario);

    $descripcion = trim($input['descripcion'] ?? '');
    $descuento = floatval($input['descuento'] ?? 0);
    $fecha_inicio = $input['fecha_inicio'] ?? date('Y-m-d H:i:s');
    $fecha_final = $input['fecha_final'] ?? null;
    $id_producto = !empty($input['id_producto']) ? intval($input['id_producto']) : null;

    if (empty($descripcion) || $descuento <= 0 || empty($fecha_final)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Todos los campos requeridos (descripcion, descuento, fecha_final) deben ser válidos."]);
        exit;
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO ofertas (descripcion, descuento, fecha_inicio, fecha_final, id_producto) VALUES (:descripcion, :descuento, :fecha_inicio, :fecha_final, :id_producto)");
        $stmt->execute([
            'descripcion'  => $descripcion,
            'descuento'    => $descuento,
            'fecha_inicio' => $fecha_inicio,
            'fecha_final'  => $fecha_final,
            'id_producto'  => $id_producto
        ]);

        $idNueva = $pdo->lastInsertId();
        echo json_encode([
            "status" => "success",
            "mensaje" => "Oferta creada exitosamente.",
            "id_oferta" => $idNueva
        ]);
    } catch (\PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al crear la oferta: " . $e->getMessage()]);
    }
}

function actualizarOferta($pdo) {
    $input = json_decode(file_get_contents('php://input'), true) ?? [];

    $idUsuario = $input['id_usuario'] ?? $_GET['id_usuario'] ?? null;
    verificarRolAdmin($pdo, $idUsuario);

    $id_oferta = intval($input['id_oferta'] ?? 0);
    $descripcion = trim($input['descripcion'] ?? '');
    $descuento = floatval($input['descuento'] ?? 0);
    $fecha_inicio = $input['fecha_inicio'] ?? null;
    $fecha_final = $input['fecha_final'] ?? null;
    $id_producto = !empty($input['id_producto']) ? intval($input['id_producto']) : null;

    if ($id_oferta <= 0 || empty($descripcion) || $descuento <= 0 || empty($fecha_final)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Datos incompletos para actualizar la oferta."]);
        exit;
    }

    try {
        $stmt = $pdo->prepare("UPDATE ofertas SET descripcion = :descripcion, descuento = :descuento, fecha_inicio = :fecha_inicio, fecha_final = :fecha_final, id_producto = :id_producto WHERE id_oferta = :id_oferta");
        $stmt->execute([
            'descripcion'  => $descripcion,
            'descuento'    => $descuento,
            'fecha_inicio' => $fecha_inicio,
            'fecha_final'  => $fecha_final,
            'id_producto'  => $id_producto,
            'id_oferta'    => $id_oferta
        ]);

        echo json_encode(["status" => "success", "mensaje" => "Oferta actualizada exitosamente."]);
    } catch (\PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al actualizar la oferta: " . $e->getMessage()]);
    }
}

function eliminarOferta($pdo) {
    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $id_oferta = intval($input['id_oferta'] ?? $_GET['id_oferta'] ?? 0);
    $idUsuario = $input['id_usuario'] ?? $_GET['id_usuario'] ?? null;

    verificarRolAdmin($pdo, $idUsuario);

    if ($id_oferta <= 0) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "ID de oferta inválido."]);
        exit;
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM ofertas WHERE id_oferta = :id");
        $stmt->execute(['id' => $id_oferta]);

        echo json_encode(["status" => "success", "mensaje" => "Oferta eliminada exitosamente."]);
    } catch (\PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al eliminar la oferta: " . $e->getMessage()]);
    }
}
?>
