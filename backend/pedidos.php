<?php
// ============================================================
//  pedidos.php — Endpoint para gestión de pedidos
//
//  POST (sin ?action)         → crear pedido (cliente)
//  GET  ?estado=Pendiente     → listar pedidos (admin)
//  GET  ?id_usuario=N         → pedidos del cliente
//  POST ?action=aceptar&id=N  → aceptar pedido (admin)
// ============================================================

// ─── CORS: permitir peticiones desde Angular ─────────────────
header("Access-Control-Allow-Origin: http://localhost:4200");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once 'conexion.php'; // Provee $pdo (PDO)

$method = $_SERVER['REQUEST_METHOD'];
$input  = json_decode(file_get_contents('php://input'), true) ?? [];

// ─── Helper: responder JSON ───────────────────────────────────
function responder(int $code, array $data): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit();
}

// ─── Helper: verificar rol ────────────────────────────────────
function getRol(PDO $pdo, int $id_usuario): string {
    $stmt = $pdo->prepare("SELECT rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
    $stmt->execute(['id' => $id_usuario]);
    $u = $stmt->fetch();
    return $u ? $u['rol'] : '';
}

// ============================================================
//  POST — Crear pedido (cliente)
//  Tabla real: detallepedido (sin guion bajo)
//  Columna fecha en pedidos: fecha (no fecha_pedido)
//  Stock: descuento atómico con transacción PDO
// ============================================================
if ($method === 'POST' && !isset($_GET['action'])) {

    $id_usuario  = isset($input['id_usuario'])  ? (int)$input['id_usuario']  : 0;
    $metodo_pago = $input['metodo_pago'] ?? 'Efectivo';
    $alias_pago  = ($metodo_pago === 'Alias' && !empty($input['alias_pago']))
                   ? trim($input['alias_pago'])
                   : null;
    $items       = $input['items'] ?? [];

    // ── Validaciones iniciales ────────────────────────────────
    if ($id_usuario <= 0) {
        responder(400, ['status' => 'error', 'mensaje' => 'id_usuario inválido o ausente.']);
    }
    if (empty($items)) {
        responder(400, ['status' => 'error', 'mensaje' => 'El carrito está vacío.']);
    }
    if (!in_array($metodo_pago, ['Efectivo', 'Alias'])) {
        responder(400, ['status' => 'error', 'mensaje' => 'Método de pago inválido.']);
    }
    if ($metodo_pago === 'Alias' && empty($alias_pago)) {
        responder(400, ['status' => 'error', 'mensaje' => 'El alias de pago es obligatorio cuando se paga por Alias.']);
    }

    // ── Verificar que sea cliente ─────────────────────────────
    $rol = getRol($pdo, $id_usuario);
    if ($rol !== 'Cliente') {
        responder(403, ['status' => 'error', 'mensaje' => 'Solo los clientes pueden realizar pedidos.']);
    }

    // ── Pre-validar items y calcular precios desde la BD ──────
    // (nunca confiamos en precios del frontend)
    $itemsValidados = [];
    $total = 0.0;

    foreach ($items as $item) {
        $id_prod  = (int)($item['id_producto'] ?? 0);
        $cantidad = (int)($item['cantidad']    ?? 0);

        if ($id_prod <= 0 || $cantidad <= 0) continue;

        $stmt = $pdo->prepare(
            "SELECT precio, stock, nombre FROM productos WHERE id_producto = :id AND publicado = 1 LIMIT 1"
        );
        $stmt->execute(['id' => $id_prod]);
        $prod = $stmt->fetch();

        if (!$prod) {
            responder(404, ['status' => 'error', 'mensaje' => "Producto ID $id_prod no encontrado o no disponible."]);
        }
        if ($prod['stock'] < $cantidad) {
            responder(409, [
                'status'  => 'error',
                'mensaje' => "Stock insuficiente para \"{$prod['nombre']}\". Disponible: {$prod['stock']}, solicitado: $cantidad."
            ]);
        }

        $subtotal        = round((float)$prod['precio'] * $cantidad, 2);
        $total          += $subtotal;
        $itemsValidados[] = [
            'id_producto'     => $id_prod,
            'cantidad'        => $cantidad,
            'precio_unitario' => (float)$prod['precio'],
            'descuento'       => 0.00,
            'subtotal'        => $subtotal
        ];
    }

    if (empty($itemsValidados)) {
        responder(400, ['status' => 'error', 'mensaje' => 'No se encontraron productos válidos en el pedido.']);
    }

    // ── Transacción atómica ───────────────────────────────────
    try {
        $pdo->beginTransaction();

        // 1. Insertar pedido principal
        //    Columna real: fecha (no fecha_pedido) — DEFAULT current_timestamp()
        $stmtPedido = $pdo->prepare(
            "INSERT INTO pedidos (id_usuario, total, estado, metodo_pago, alias_pago)
             VALUES (:id_usuario, :total, 'Pendiente', :metodo_pago, :alias_pago)"
        );
        $stmtPedido->execute([
            'id_usuario'  => $id_usuario,
            'total'       => round($total, 2),
            'metodo_pago' => $metodo_pago,
            'alias_pago'  => $alias_pago
        ]);
        $id_pedido = (int)$pdo->lastInsertId();

        // 2. Insertar detalle y descontar stock atómicamente
        //    Tabla real: detallepedido (sin guion bajo)
        $stmtDetalle = $pdo->prepare(
            "INSERT INTO detallepedido
               (id_pedido, id_producto, cantidad, precio_unitario, descuento, subtotal)
             VALUES
               (:id_pedido, :id_producto, :cantidad, :precio_unitario, :descuento, :subtotal)"
        );

        // UPDATE con AND stock >= cantidad garantiza atomicidad sin race condition
        $stmtStock = $pdo->prepare(
            "UPDATE productos
             SET stock = stock - :cantidad
             WHERE id_producto = :id_producto AND stock >= :cantidad_check"
        );

        foreach ($itemsValidados as $d) {
            // 2a. Insertar línea de detalle
            $stmtDetalle->execute([
                'id_pedido'       => $id_pedido,
                'id_producto'     => $d['id_producto'],
                'cantidad'        => $d['cantidad'],
                'precio_unitario' => $d['precio_unitario'],
                'descuento'       => $d['descuento'],
                'subtotal'        => $d['subtotal']
            ]);

            // 2b. Descuento atómico de stock
            $stmtStock->execute([
                'cantidad'       => $d['cantidad'],
                'id_producto'    => $d['id_producto'],
                'cantidad_check' => $d['cantidad']   // AND stock >= cantidad
            ]);

            // Si no se actualizó ninguna fila → stock insuficiente (race condition)
            if ($stmtStock->rowCount() === 0) {
                $pdo->rollBack();
                responder(409, [
                    'status'  => 'error',
                    'mensaje' => "Stock insuficiente para el producto ID {$d['id_producto']} al momento de confirmar."
                ]);
            }
        }

        // 3. Vaciar carrito del usuario
        $pdo->prepare("DELETE FROM carrito WHERE id_usuario = :id")->execute(['id' => $id_usuario]);

        // 4. Commit
        $pdo->commit();

        responder(201, [
            'status'    => 'success',
            'mensaje'   => 'Pedido realizado con éxito.',
            'id_pedido' => $id_pedido,
            'total'     => round($total, 2)
        ]);

    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        responder(500, [
            'status'  => 'error',
            'mensaje' => 'Error interno al procesar el pedido: ' . $e->getMessage()
        ]);
    }
}

// ============================================================
//  POST ?action=aceptar&id=N — Aceptar pedido (admin)
// ============================================================
if ($method === 'POST' && isset($_GET['action']) && $_GET['action'] === 'aceptar') {
    $id_pedido  = (int)($_GET['id'] ?? 0);
    $id_usuario = (int)($input['id_usuario'] ?? 0);

    if ($id_pedido <= 0 || $id_usuario <= 0) {
        responder(400, ['status' => 'error', 'mensaje' => 'Parámetros inválidos.']);
    }
    if (getRol($pdo, $id_usuario) !== 'Administrador') {
        responder(403, ['status' => 'error', 'mensaje' => 'Acción reservada para administradores.']);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            "UPDATE pedidos SET estado = 'Aceptado' WHERE id_pedido = :id AND estado = 'Pendiente'"
        );
        $stmt->execute(['id' => $id_pedido]);

        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            responder(404, ['status' => 'error', 'mensaje' => 'Pedido no encontrado o ya procesado.']);
        }

        $pdo->commit();
        responder(200, ['status' => 'success', 'mensaje' => 'Pedido aceptado.', 'id_pedido' => $id_pedido]);

    } catch (PDOException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        responder(500, ['status' => 'error', 'mensaje' => 'Error al aceptar el pedido: ' . $e->getMessage()]);
    }
}

// ============================================================
//  GET — Listar pedidos (admin o cliente)
// ============================================================
if ($method === 'GET') {
    $id_usuario = (int)($_GET['id_usuario'] ?? 0);
    $estado     = $_GET['estado'] ?? null;

    if ($id_usuario <= 0) {
        responder(400, ['status' => 'error', 'mensaje' => 'Falta id_usuario.']);
    }

    $rol = getRol($pdo, $id_usuario);

    try {
        if ($rol === 'Administrador') {
            if ($estado) {
                $stmt = $pdo->prepare(
                    "SELECT p.*, u.nombre, u.apellido, u.correo
                     FROM pedidos p
                     JOIN usuarios u ON u.id_usuario = p.id_usuario
                     WHERE p.estado = :estado
                     ORDER BY p.fecha DESC"
                );
                $stmt->execute(['estado' => $estado]);
            } else {
                $stmt = $pdo->prepare(
                    "SELECT p.*, u.nombre, u.apellido, u.correo
                     FROM pedidos p
                     JOIN usuarios u ON u.id_usuario = p.id_usuario
                     ORDER BY p.fecha DESC"
                );
                $stmt->execute();
            }
        } elseif ($rol === 'Cliente') {
            $stmt = $pdo->prepare(
                "SELECT * FROM pedidos WHERE id_usuario = :id ORDER BY fecha DESC"
            );
            $stmt->execute(['id' => $id_usuario]);
        } else {
            responder(403, ['status' => 'error', 'mensaje' => 'No autorizado.']);
        }

        $pedidos = $stmt->fetchAll();
        responder(200, ['status' => 'success', 'data' => $pedidos, 'total' => count($pedidos)]);

    } catch (PDOException $e) {
        responder(500, ['status' => 'error', 'mensaje' => 'Error al obtener pedidos: ' . $e->getMessage()]);
    }
}

responder(405, ['status' => 'error', 'mensaje' => 'Método no permitido.']);
?>