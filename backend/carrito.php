<?php
// ============================================================
//  carrito.php — Endpoint CRUD para el carrito de compras
//
//  GET    ?id_usuario=N          → obtener carrito del usuario
//  POST   { id_usuario, id_producto, cantidad }  → agregar/acumular
//  PUT    { id_carrito, id_usuario, cantidad }   → actualizar cantidad
//  DELETE { id_carrito, id_usuario }             → eliminar un item
//  DELETE { id_usuario, vaciar: true }           → vaciar todo el carrito
//
//  Seguridad: todas las operaciones validan que el id_usuario
//  del request corresponda a un usuario con rol 'Cliente'.
//  No se permite operar sobre el carrito de otro usuario.
// ============================================================

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

require_once 'conexion.php';

$method = $_SERVER['REQUEST_METHOD'];

// ─── Helpers ────────────────────────────────────────────────

/**
 * Verifica que el usuario exista y tenga rol 'Cliente'.
 * Retorna el array del usuario o termina con error 403.
 */
function verificarCliente(PDO $pdo, int $id_usuario): array {
    $stmt = $pdo->prepare(
        "SELECT id_usuario, nombre, rol FROM usuarios WHERE id_usuario = :id LIMIT 1"
    );
    $stmt->execute(['id' => $id_usuario]);
    $usuario = $stmt->fetch();

    if (!$usuario) {
        http_response_code(404);
        echo json_encode(["status" => "error", "mensaje" => "Usuario no encontrado."]);
        exit;
    }
    if ($usuario['rol'] !== 'Cliente') {
        http_response_code(403);
        echo json_encode(["status" => "error", "mensaje" => "Acceso denegado. Solo los clientes pueden usar el carrito."]);
        exit;
    }
    return $usuario;
}

/**
 * Obtiene el stock disponible de un producto.
 * Retorna el producto o termina con error 404.
 */
function obtenerProducto(PDO $pdo, int $id_producto): array {
    $stmt = $pdo->prepare(
        "SELECT id_producto, nombre, precio, stock FROM productos WHERE id_producto = :id LIMIT 1"
    );
    $stmt->execute(['id' => $id_producto]);
    $producto = $stmt->fetch();

    if (!$producto) {
        http_response_code(404);
        echo json_encode(["status" => "error", "mensaje" => "Producto no encontrado."]);
        exit;
    }
    return $producto;
}

// ─── GET — Obtener carrito del usuario ──────────────────────
if ($method === 'GET') {
    if (empty($_GET['id_usuario'])) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Se requiere id_usuario."]);
        exit;
    }

    $id_usuario = (int) $_GET['id_usuario'];
    verificarCliente($pdo, $id_usuario);

    try {
        $stmt = $pdo->prepare(
            "SELECT
                c.id_carrito,
                c.id_usuario,
                c.id_producto,
                c.cantidad,
                c.fecha_agregado,
                p.nombre,
                p.descripcion,
                p.precio            AS precio_unitario,
                p.stock,
                (p.precio * c.cantidad) AS subtotal
             FROM carrito c
             INNER JOIN productos p ON p.id_producto = c.id_producto
             WHERE c.id_usuario = :id_usuario
             ORDER BY c.fecha_agregado DESC"
        );
        $stmt->execute(['id_usuario' => $id_usuario]);
        $items = $stmt->fetchAll();

        // Calcular totales
        $total_items    = array_sum(array_column($items, 'cantidad'));
        $total_general  = array_sum(array_column($items, 'subtotal'));

        echo json_encode([
            "status"        => "success",
            "data"          => $items,
            "total_items"   => (int) $total_items,
            "total_general" => (float) $total_general
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al obtener carrito: " . $e->getMessage()]);
    }
    exit;
}

// ─── POST — Agregar producto al carrito ─────────────────────
if ($method === 'POST') {
    $data = json_decode(file_get_contents("php://input"));

    if (empty($data->id_usuario) || empty($data->id_producto) || !isset($data->cantidad)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Faltan campos requeridos: id_usuario, id_producto, cantidad."]);
        exit;
    }

    $id_usuario  = (int) $data->id_usuario;
    $id_producto = (int) $data->id_producto;
    $cantidad    = (int) $data->cantidad;

    if ($cantidad < 1) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "La cantidad debe ser al menos 1."]);
        exit;
    }

    verificarCliente($pdo, $id_usuario);
    $producto = obtenerProducto($pdo, $id_producto);

    try {
        // ¿Ya existe en el carrito de este usuario?
        $stmtExiste = $pdo->prepare(
            "SELECT id_carrito, cantidad FROM carrito
             WHERE id_usuario = :id_usuario AND id_producto = :id_producto LIMIT 1"
        );
        $stmtExiste->execute(['id_usuario' => $id_usuario, 'id_producto' => $id_producto]);
        $itemExistente = $stmtExiste->fetch();

        if ($itemExistente) {
            // Acumular cantidad
            $nuevaCantidad = $itemExistente['cantidad'] + $cantidad;

            // Verificar stock
            if ($nuevaCantidad > $producto['stock']) {
                http_response_code(422);
                echo json_encode([
                    "status"  => "error",
                    "mensaje" => "Stock insuficiente. Disponible: {$producto['stock']} unidades. Ya tenés {$itemExistente['cantidad']} en el carrito.",
                    "stock"   => (int) $producto['stock']
                ]);
                exit;
            }

            $stmtUpdate = $pdo->prepare(
                "UPDATE carrito SET cantidad = :cantidad WHERE id_carrito = :id_carrito"
            );
            $stmtUpdate->execute([
                'cantidad'   => $nuevaCantidad,
                'id_carrito' => $itemExistente['id_carrito']
            ]);

            echo json_encode([
                "status"  => "success",
                "mensaje" => "Cantidad actualizada en el carrito.",
                "accion"  => "actualizado",
                "cantidad_nueva" => $nuevaCantidad
            ]);
        } else {
            // Verificar stock para nuevo item
            if ($cantidad > $producto['stock']) {
                http_response_code(422);
                echo json_encode([
                    "status"  => "error",
                    "mensaje" => "Stock insuficiente. Solo hay {$producto['stock']} unidades disponibles.",
                    "stock"   => (int) $producto['stock']
                ]);
                exit;
            }

            $stmtInsert = $pdo->prepare(
                "INSERT INTO carrito (id_usuario, id_producto, cantidad)
                 VALUES (:id_usuario, :id_producto, :cantidad)"
            );
            $stmtInsert->execute([
                'id_usuario'  => $id_usuario,
                'id_producto' => $id_producto,
                'cantidad'    => $cantidad
            ]);

            echo json_encode([
                "status"  => "success",
                "mensaje" => "Producto agregado al carrito.",
                "accion"  => "agregado",
                "id_carrito" => (int) $pdo->lastInsertId()
            ]);
        }
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al agregar al carrito: " . $e->getMessage()]);
    }
    exit;
}

// ─── PUT — Actualizar cantidad de un item ───────────────────
if ($method === 'PUT') {
    $data = json_decode(file_get_contents("php://input"));

    if (empty($data->id_carrito) || empty($data->id_usuario) || !isset($data->cantidad)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Faltan campos: id_carrito, id_usuario, cantidad."]);
        exit;
    }

    $id_carrito = (int) $data->id_carrito;
    $id_usuario = (int) $data->id_usuario;
    $cantidad   = (int) $data->cantidad;

    if ($cantidad < 1) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "La cantidad mínima es 1. Para eliminar el producto usá la opción Eliminar."]);
        exit;
    }

    verificarCliente($pdo, $id_usuario);

    try {
        // Verificar que el item pertenece al usuario (seguridad)
        $stmtItem = $pdo->prepare(
            "SELECT c.id_carrito, c.id_producto, c.id_usuario
             FROM carrito c
             WHERE c.id_carrito = :id_carrito AND c.id_usuario = :id_usuario
             LIMIT 1"
        );
        $stmtItem->execute(['id_carrito' => $id_carrito, 'id_usuario' => $id_usuario]);
        $item = $stmtItem->fetch();

        if (!$item) {
            http_response_code(404);
            echo json_encode(["status" => "error", "mensaje" => "Item no encontrado en tu carrito."]);
            exit;
        }

        // Verificar stock del producto
        $producto = obtenerProducto($pdo, (int) $item['id_producto']);

        if ($cantidad > $producto['stock']) {
            http_response_code(422);
            echo json_encode([
                "status"  => "error",
                "mensaje" => "Stock insuficiente. Solo hay {$producto['stock']} unidades disponibles.",
                "stock"   => (int) $producto['stock']
            ]);
            exit;
        }

        $stmtUpdate = $pdo->prepare(
            "UPDATE carrito SET cantidad = :cantidad WHERE id_carrito = :id_carrito"
        );
        $stmtUpdate->execute(['cantidad' => $cantidad, 'id_carrito' => $id_carrito]);

        echo json_encode([
            "status"   => "success",
            "mensaje"  => "Cantidad actualizada.",
            "cantidad" => $cantidad
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al actualizar: " . $e->getMessage()]);
    }
    exit;
}

// ─── DELETE — Eliminar item o vaciar carrito ─────────────────
if ($method === 'DELETE') {
    $data = json_decode(file_get_contents("php://input"));

    if (empty($data->id_usuario)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Se requiere id_usuario."]);
        exit;
    }

    $id_usuario = (int) $data->id_usuario;
    verificarCliente($pdo, $id_usuario);

    try {
        // Vaciar todo el carrito
        if (!empty($data->vaciar) && $data->vaciar === true) {
            $stmt = $pdo->prepare("DELETE FROM carrito WHERE id_usuario = :id_usuario");
            $stmt->execute(['id_usuario' => $id_usuario]);
            echo json_encode(["status" => "success", "mensaje" => "Carrito vaciado."]);
            exit;
        }

        // Eliminar un item específico
        if (empty($data->id_carrito)) {
            http_response_code(400);
            echo json_encode(["status" => "error", "mensaje" => "Se requiere id_carrito o el flag vaciar:true."]);
            exit;
        }

        $id_carrito = (int) $data->id_carrito;

        // Verificar que el item pertenece al usuario (seguridad)
        $stmtCheck = $pdo->prepare(
            "SELECT id_carrito FROM carrito
             WHERE id_carrito = :id_carrito AND id_usuario = :id_usuario LIMIT 1"
        );
        $stmtCheck->execute(['id_carrito' => $id_carrito, 'id_usuario' => $id_usuario]);

        if (!$stmtCheck->fetch()) {
            http_response_code(404);
            echo json_encode(["status" => "error", "mensaje" => "Item no encontrado en tu carrito."]);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM carrito WHERE id_carrito = :id_carrito AND id_usuario = :id_usuario");
        $stmt->execute(['id_carrito' => $id_carrito, 'id_usuario' => $id_usuario]);

        echo json_encode(["status" => "success", "mensaje" => "Producto eliminado del carrito."]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al eliminar del carrito: " . $e->getMessage()]);
    }
    exit;
}

// Método no soportado
http_response_code(405);
echo json_encode(["status" => "error", "mensaje" => "Método HTTP no soportado."]);
?>
