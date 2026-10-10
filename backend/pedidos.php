<?php
// ============================================================
//  pedidos.php — Endpoint para gestión de pedidos
//
//  POST (sin ?action)         → crear pedido (cliente)
//  GET  ?estado=Pendiente     → listar pedidos (admin)
//  GET  ?stream=1             → SSE: escucha pedidos en tiempo real
//  POST ?action=aceptar&id=N  → aceptar pedido (admin)
// ============================================================

// ─── CORS: permitir peticiones desde Angular ─────────────────
header("Access-Control-Allow-Origin: http://localhost:4200");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header("Content-Type: text/plain");
    http_response_code(200);
    exit();
}

// ─── SSE — Endpoint de eventos en tiempo real ─────────────────
// Se procesa ANTES de establecer Content-Type: application/json
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['stream']) && $_GET['stream'] === '1') {
    require_once 'conexion.php';

    $id_usuario = (int)($_GET['id_usuario'] ?? 0);
    if ($id_usuario <= 0) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(400);
        echo json_encode(['status' => 'error', 'mensaje' => 'id_usuario inválido.']);
        exit();
    }

    // Verificar que sea Administrador
    $stmtRol = $pdo->prepare("SELECT rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
    $stmtRol->execute(['id' => $id_usuario]);
    $uRol = $stmtRol->fetch();
    if (!$uRol || $uRol['rol'] !== 'Administrador') {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(403);
        echo json_encode(['status' => 'error', 'mensaje' => 'No autorizado.']);
        exit();
    }

    // Configurar cabeceras SSE
    header('Content-Type: text/event-stream; charset=UTF-8');
    header('Cache-Control: no-cache, no-store');
    header('X-Accel-Buffering: no');  // Nginx: deshabilitar buffering
    header('Connection: keep-alive');

    // Deshabilitar output buffering de PHP
    if (ob_get_level() > 0) ob_end_flush();
    set_time_limit(60); // máximo 60 s de stream para evitar procesos zombie

    $pollCount = 0;
    $maxPolls  = 12;   // 12 × 5 s = 60 s máximo por conexión SSE

    while ($pollCount < $maxPolls) {
        // Emitir comentario keep-alive
        echo ": keep-alive\n\n";

        // Consultar pedidos pendientes
        try {
            $stmt = $pdo->prepare(
                "SELECT p.*, u.nombre AS nombre_cliente,
                        u.apellido AS apellido_cliente, u.correo AS correo_cliente
                 FROM pedidos p
                 JOIN usuarios u ON u.id_usuario = p.id_usuario
                 WHERE p.estado = 'Pendiente'
                 ORDER BY p.fecha DESC"
            );
            $stmt->execute();
            $pedidos = $stmt->fetchAll(PDO::FETCH_ASSOC);

            if (!empty($pedidos)) {
                $data = json_encode(['pedidos' => $pedidos], JSON_UNESCAPED_UNICODE);
                echo "event: pedidos\n";
                echo "data: {$data}\n\n";
            }
        } catch (PDOException $e) {
            echo "event: error\n";
            echo "data: {\"mensaje\":\"DB error\"}\n\n";
        }

        if (ob_get_level() > 0) ob_flush();
        flush();

        // Si el cliente desconectó, salir
        if (connection_aborted()) break;

        sleep(5);
        $pollCount++;
    }

    // Emitir evento de fin de stream para que el cliente sepa que debe reconectar
    echo "event: end\n";
    echo "data: {\"fin\":\"reconectar\"}\n\n";
    if (ob_get_level() > 0) ob_flush();
    flush();
    exit();
}

// Para todas las demás rutas: responder JSON
header("Content-Type: application/json; charset=UTF-8");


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

        // ── Construir objeto factura completo ─────────────────────
        // 1. Datos del pedido y del cliente
        $stmtP = $pdo->prepare(
            "SELECT p.id_pedido, p.total, p.metodo_pago, p.alias_pago, p.fecha,
                    u.nombre, u.apellido, u.correo, u.telefono, u.cuil,
                    u.direccion, u.ciudad
             FROM pedidos p
             JOIN usuarios u ON u.id_usuario = p.id_usuario
             WHERE p.id_pedido = :id LIMIT 1"
        );
        $stmtP->execute(['id' => $id_pedido]);
        $ped = $stmtP->fetch(PDO::FETCH_ASSOC);

        // 2. Ítems del detalle con nombre del producto
        $stmtD = $pdo->prepare(
            "SELECT dp.id_producto AS codigo,
                    pr.nombre     AS descripcion,
                    dp.cantidad,
                    dp.precio_unitario,
                    dp.descuento,
                    dp.subtotal   AS importe
             FROM detallepedido dp
             JOIN productos pr ON pr.id_producto = dp.id_producto
             WHERE dp.id_pedido = :id"
        );
        $stmtD->execute(['id' => $id_pedido]);
        $items = $stmtD->fetchAll(PDO::FETCH_ASSOC);

        // 3. Calcular subtotal y descuento total
        $subtotal       = array_sum(array_column($items, 'precio_unitario') !== []
            ? array_map(fn($i) => $i['precio_unitario'] * $i['cantidad'], $items)
            : [0]);
        $descuento_total = array_sum(array_column($items, 'descuento'));
        $total           = (float)($ped['total'] ?? 0);

        // 4. Alertas de stock bajo (stock <= 5 luego del pedido)
        $alertasStockBajo = [];
        foreach ($items as $item) {
            $stmtSt = $pdo->prepare("SELECT stock, nombre FROM productos WHERE id_producto = :id LIMIT 1");
            $stmtSt->execute(['id' => $item['codigo']]);
            $st = $stmtSt->fetch(PDO::FETCH_ASSOC);
            if ($st && (int)$st['stock'] <= 5) {
                $alertasStockBajo[] = [
                    'id_producto' => (int)$item['codigo'],
                    'nombre'      => $st['nombre'],
                    'stock'       => (int)$st['stock']
                ];
            }
        }

        $factura = [
            'num_comprobante' => $id_pedido,
            'num_formateado'  => str_pad($id_pedido, 8, '0', STR_PAD_LEFT),
            'fecha'           => $ped['fecha'] ?? date('Y-m-d H:i:s'),
            'metodo_pago'     => $ped['metodo_pago'] ?? 'Efectivo',
            'alias_pago'      => $ped['alias_pago']  ?? null,
            'cliente' => [
                'nombre'    => $ped['nombre']    ?? '',
                'apellido'  => $ped['apellido']  ?? '',
                'correo'    => $ped['correo']    ?? '',
                'telefono'  => $ped['telefono']  ?? '',
                'cuil'      => $ped['cuil']      ?? '',
                'direccion' => $ped['direccion'] ?? '',
                'ciudad'    => $ped['ciudad']    ?? ''
            ],
            'items'           => $items,
            'subtotal'        => round($subtotal, 2),
            'descuento_total' => round($descuento_total, 2),
            'iva'             => 0,
            'total'           => round($total, 2)
        ];

        responder(200, [
            'status'            => 'success',
            'mensaje'           => 'Pedido aceptado.',
            'id_pedido'         => $id_pedido,
            'factura'           => $factura,
            'alertas_stock_bajo' => $alertasStockBajo
        ]);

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