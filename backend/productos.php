<?php
// ============================================================
//  productos.php — Endpoint de productos
//
//  GET  /backend/productos.php                → todos (admin)
//  GET  /backend/productos.php?id=N           → uno por id
//  GET  /backend/productos.php?publicados=1   → solo publicados (clientes)
//  PUT  body: { id_producto, id_usuario, stock? publicado? } → actualizar (admin)
//
//  Seguridad PUT: valida que id_usuario tenga rol Administrador.
// ============================================================

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, PUT, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

require_once 'conexion.php';

$method = $_SERVER['REQUEST_METHOD'];

// ─── Helper: verificar Administrador ────────────────────────
function verificarAdministrador(PDO $pdo, int $id_usuario): void {
    $stmt = $pdo->prepare(
        "SELECT rol FROM usuarios WHERE id_usuario = :id LIMIT 1"
    );
    $stmt->execute(['id' => $id_usuario]);
    $u = $stmt->fetch();

    if (!$u) {
        http_response_code(404);
        echo json_encode(["status" => "error", "mensaje" => "Usuario no encontrado."]);
        exit;
    }
    if ($u['rol'] !== 'Administrador') {
        http_response_code(403);
        echo json_encode(["status" => "error", "mensaje" => "Acceso denegado. Solo los administradores pueden modificar productos."]);
        exit;
    }
}

// ─── GET ─────────────────────────────────────────────────────
if ($method === 'GET') {
    try {
        // ¿Solo publicados? (para el catálogo del cliente)
        $soloPublicados = !empty($_GET['publicados']) && $_GET['publicados'] == '1';

        $wherePublicado = $soloPublicados ? "AND p.publicado = 1" : "";

        if (!empty($_GET['id'])) {
            // Un producto específico por id
            $id = (int) $_GET['id'];
            $stmt = $pdo->prepare(
                "SELECT p.id_producto, p.nombre, p.descripcion, p.precio,
                        p.stock, p.publicado, p.id_categoria,
                        c.nombre AS categoria
                 FROM productos p
                 LEFT JOIN categorias c ON c.id_categoria = p.id_categoria
                 WHERE p.id_producto = :id $wherePublicado
                 LIMIT 1"
            );
            $stmt->execute(['id' => $id]);
            $producto = $stmt->fetch();

            if ($producto) {
                echo json_encode(["status" => "success", "data" => $producto]);
            } else {
                http_response_code(404);
                echo json_encode(["status" => "error", "mensaje" => "Producto no encontrado."]);
            }
        } else {
            // Todos los productos
            $sql = "SELECT p.id_producto, p.nombre, p.descripcion, p.precio,
                           p.stock, p.publicado, p.id_categoria,
                           c.nombre AS categoria
                    FROM productos p
                    LEFT JOIN categorias c ON c.id_categoria = p.id_categoria
                    WHERE 1=1 $wherePublicado
                    ORDER BY c.nombre ASC, p.nombre ASC";

            $stmt = $pdo->query($sql);
            $productos = $stmt->fetchAll();
            echo json_encode(["status" => "success", "data" => $productos]);
        }
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al consultar productos: " . $e->getMessage()]);
    }
    exit;
}

// ─── PUT — Actualizar stock o publicado ──────────────────────
if ($method === 'PUT') {
    $data = json_decode(file_get_contents("php://input"));

    if (empty($data->id_producto) || empty($data->id_usuario)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Faltan campos requeridos: id_producto, id_usuario."]);
        exit;
    }

    $id_producto = (int) $data->id_producto;
    $id_usuario  = (int) $data->id_usuario;

    // Verificar que sea Administrador
    verificarAdministrador($pdo, $id_usuario);

    // ¿Qué se está actualizando?
    $actualizarStock     = isset($data->stock);
    $actualizarPublicado = isset($data->publicado);

    if (!$actualizarStock && !$actualizarPublicado) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Debes enviar al menos 'stock' o 'publicado' para actualizar."]);
        exit;
    }

    try {
        // Verificar que el producto existe
        $stmtCheck = $pdo->prepare("SELECT id_producto FROM productos WHERE id_producto = :id LIMIT 1");
        $stmtCheck->execute(['id' => $id_producto]);
        if (!$stmtCheck->fetch()) {
            http_response_code(404);
            echo json_encode(["status" => "error", "mensaje" => "Producto no encontrado."]);
            exit;
        }

        // ── Actualizar stock ──
        if ($actualizarStock) {
            $stock = $data->stock;

            // Validaciones de stock
            if (!is_numeric($stock)) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El stock debe ser un número válido."]);
                exit;
            }
            $stock = (int) $stock;
            if ($stock < 0) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El stock no puede ser negativo."]);
                exit;
            }
            // Verificar que no sea decimal
            if ($stock != $data->stock) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El stock debe ser un número entero, sin decimales."]);
                exit;
            }

            $stmt = $pdo->prepare("UPDATE productos SET stock = :stock WHERE id_producto = :id");
            $stmt->execute(['stock' => $stock, 'id' => $id_producto]);

            echo json_encode([
                "status"  => "success",
                "mensaje" => "Stock actualizado correctamente.",
                "stock"   => $stock
            ]);
            exit;
        }

        // ── Actualizar publicado ──
        if ($actualizarPublicado) {
            $publicado = (int) $data->publicado;
            if ($publicado !== 0 && $publicado !== 1) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El valor de publicado debe ser 0 o 1."]);
                exit;
            }

            $stmt = $pdo->prepare("UPDATE productos SET publicado = :publicado WHERE id_producto = :id");
            $stmt->execute(['publicado' => $publicado, 'id' => $id_producto]);

            $estadoTexto = $publicado === 1 ? 'publicado' : 'ocultado';
            echo json_encode([
                "status"    => "success",
                "mensaje"   => "Producto $estadoTexto correctamente.",
                "publicado" => $publicado
            ]);
            exit;
        }

    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al actualizar producto: " . $e->getMessage()]);
    }
    exit;
}

// Método no soportado
http_response_code(405);
echo json_encode(["status" => "error", "mensaje" => "Método HTTP no soportado."]);
?>
