<?php
// ============================================================
//  cambiar-estado-pedido.php — Modificación de Estado y Stock
// ============================================================

$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/conexion.php';

function responder(int $code, array $data): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit();
}

$input = json_decode(file_get_contents('php://input'), true) ?? [];

$id_pedido  = (int)($input['id_pedido'] ?? $_POST['id_pedido'] ?? $_GET['id'] ?? $_GET['id_pedido'] ?? 0);
$estadoRaw  = strtolower(trim($input['estado'] ?? $_POST['estado'] ?? $_GET['estado'] ?? ''));
$id_usuario = (int)($input['id_usuario'] ?? $_POST['id_usuario'] ?? $_GET['id_usuario'] ?? 0);

if ($id_pedido <= 0) {
    responder(400, [
        'success' => false,
        'status'  => 'error',
        'message' => 'Parámetro id_pedido inválido o no proporcionado.',
        'mensaje' => 'Parámetro id_pedido inválido o no proporcionado.'
    ]);
}

// ─── Normalización de estado (coincidencia exacta con ENUM de MySQL) ───
$mapEstados = [
    'pendiente' => 'Pendiente',
    'aceptado'  => 'Aceptado',
    'entregado' => 'Entregado',
    'cancelado' => 'Cancelado'
];

if (!isset($mapEstados[$estadoRaw])) {
    responder(400, [
        'success' => false,
        'status'  => 'error',
        'message' => 'Estado no permitido. Debe ser uno de: Pendiente, Aceptado, Entregado, Cancelado',
        'mensaje' => 'Estado no permitido. Debe ser uno de: Pendiente, Aceptado, Entregado, Cancelado'
    ]);
}

$nuevoEstado = $mapEstados[$estadoRaw];

// ─── Verificación opcional de rol si se provee id_usuario ─────
if ($id_usuario > 0) {
    try {
        $stmtRol = $pdo->prepare("SELECT rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
        $stmtRol->execute(['id' => $id_usuario]);
        $u = $stmtRol->fetch(PDO::FETCH_ASSOC);
        if ($u && $u['rol'] !== 'Administrador') {
            responder(403, [
                'success' => false,
                'status'  => 'error',
                'message' => 'Acción reservada exclusivamente para administradores.',
                'mensaje' => 'Acción reservada exclusivamente para administradores.'
            ]);
        }
    } catch (Throwable $e) {
        // Ignorar error de lectura de rol para no bloquear flujo legítimo
    }
}

// ─── 1. Consultar estado actual del pedido ─────────────────────
try {
    $stmtPedido = $pdo->prepare("SELECT id_pedido, estado, total, id_usuario, fecha FROM pedidos WHERE id_pedido = :id LIMIT 1");
    $stmtPedido->execute(['id' => $id_pedido]);
    $pedido = $stmtPedido->fetch(PDO::FETCH_ASSOC);

    if (!$pedido) {
        responder(404, [
            'success' => false,
            'status'  => 'error',
            'message' => "Pedido #$id_pedido no encontrado.",
            'mensaje' => "Pedido #$id_pedido no encontrado."
        ]);
    }

    $estadoActual = $pedido['estado'];

    // Si ya tiene el estado solicitado, responder éxito sin re-procesar
    if (strtolower($estadoActual) === strtolower($nuevoEstado)) {
        responder(200, [
            'success'         => true,
            'status'          => 'success',
            'message'         => 'Estado actualizado correctamente',
            'mensaje'         => "El pedido #$id_pedido ya se encuentra en estado '$nuevoEstado'.",
            'id_pedido'       => $id_pedido,
            'estado'          => $nuevoEstado,
            'estado_anterior' => $estadoActual
        ]);
    }

    // ─── 2. Transacción de cambio de estado y control de stock ─────
    $pdo->beginTransaction();

    if ($nuevoEstado === 'Cancelado') {
        // Al cancelar: si no estaba cancelado previamente, reponer stock
        if ($estadoActual !== 'Cancelado') {
            $stmtDetalle = $pdo->prepare(
                "SELECT id_producto, cantidad FROM detallepedido WHERE id_pedido = :id"
            );
            $stmtDetalle->execute(['id' => $id_pedido]);
            $detalles = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

            $stmtReponer = $pdo->prepare(
                "UPDATE productos SET stock = stock + :cantidad WHERE id_producto = :id_producto"
            );
            foreach ($detalles as $item) {
                $stmtReponer->execute([
                    'cantidad'    => (int)$item['cantidad'],
                    'id_producto' => (int)$item['id_producto']
                ]);
            }
        }

    } elseif ($nuevoEstado === 'Aceptado' || $nuevoEstado === 'Entregado') {
        // Al aceptar o entregar: si venía de Cancelado, descontar nuevamente el stock repuesto
        if ($estadoActual === 'Cancelado') {
            $stmtDetalle = $pdo->prepare(
                "SELECT id_producto, cantidad FROM detallepedido WHERE id_pedido = :id"
            );
            $stmtDetalle->execute(['id' => $id_pedido]);
            $detalles = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

            foreach ($detalles as $item) {
                $stmtCheck = $pdo->prepare("SELECT stock, nombre FROM productos WHERE id_producto = :id LIMIT 1");
                $stmtCheck->execute(['id' => $item['id_producto']]);
                $prod = $stmtCheck->fetch(PDO::FETCH_ASSOC);

                if (!$prod || (int)$prod['stock'] < (int)$item['cantidad']) {
                    $nombreProd = $prod ? $prod['nombre'] : "ID {$item['id_producto']}";
                    $disp = $prod ? (int)$prod['stock'] : 0;
                    $pdo->rollBack();
                    responder(409, [
                        'success' => false,
                        'status'  => 'error',
                        'message' => "Stock insuficiente para \"$nombreProd\" al reactivar el pedido. Disponible: $disp, requerido: {$item['cantidad']}.",
                        'mensaje' => "Stock insuficiente para \"$nombreProd\" al reactivar el pedido. Disponible: $disp, requerido: {$item['cantidad']}."
                    ]);
                }
            }

            $stmtDescontar = $pdo->prepare(
                "UPDATE productos SET stock = stock - :cantidad WHERE id_producto = :id_producto AND stock >= :cantidad_check"
            );
            foreach ($detalles as $item) {
                $stmtDescontar->execute([
                    'cantidad'       => (int)$item['cantidad'],
                    'id_producto'    => (int)$item['id_producto'],
                    'cantidad_check' => (int)$item['cantidad']
                ]);

                if ($stmtDescontar->rowCount() === 0) {
                    $pdo->rollBack();
                    responder(409, [
                        'success' => false,
                        'status'  => 'error',
                        'message' => "No se pudo descontar el stock del producto ID {$item['id_producto']}.",
                        'mensaje' => "No se pudo descontar el stock del producto ID {$item['id_producto']}."
                    ]);
                }
            }
        }
        // Si venía de Pendiente: no se altera el stock porque ya fue descontado al crear el pedido

    } elseif ($nuevoEstado === 'Pendiente') {
        // Al regresar a Pendiente: si venía de Cancelado, descontar nuevamente el stock
        if ($estadoActual === 'Cancelado') {
            $stmtDetalle = $pdo->prepare(
                "SELECT id_producto, cantidad FROM detallepedido WHERE id_pedido = :id"
            );
            $stmtDetalle->execute(['id' => $id_pedido]);
            $detalles = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

            foreach ($detalles as $item) {
                $stmtCheck = $pdo->prepare("SELECT stock, nombre FROM productos WHERE id_producto = :id LIMIT 1");
                $stmtCheck->execute(['id' => $item['id_producto']]);
                $prod = $stmtCheck->fetch(PDO::FETCH_ASSOC);

                if (!$prod || (int)$prod['stock'] < (int)$item['cantidad']) {
                    $nombreProd = $prod ? $prod['nombre'] : "ID {$item['id_producto']}";
                    $disp = $prod ? (int)$prod['stock'] : 0;
                    $pdo->rollBack();
                    responder(409, [
                        'success' => false,
                        'status'  => 'error',
                        'message' => "Stock insuficiente para \"$nombreProd\" al reabrir el pedido. Disponible: $disp, requerido: {$item['cantidad']}.",
                        'mensaje' => "Stock insuficiente para \"$nombreProd\" al reabrir el pedido. Disponible: $disp, requerido: {$item['cantidad']}."
                    ]);
                }
            }

            $stmtDescontar = $pdo->prepare(
                "UPDATE productos SET stock = stock - :cantidad WHERE id_producto = :id_producto AND stock >= :cantidad_check"
            );
            foreach ($detalles as $item) {
                $stmtDescontar->execute([
                    'cantidad'       => (int)$item['cantidad'],
                    'id_producto'    => (int)$item['id_producto'],
                    'cantidad_check' => (int)$item['cantidad']
                ]);
            }
        }
    }

    // ─── Ejecución limpia del UPDATE ───────────────────────────
    $stmtUpdate = $pdo->prepare("UPDATE pedidos SET estado = :estado WHERE id_pedido = :id_pedido");
    $stmtUpdate->execute([
        'estado'    => $nuevoEstado,
        'id_pedido' => $id_pedido
    ]);

    $pdo->commit();

    // ─── 3. Si pasa a Aceptado o Entregado, generar factura opcional ───
    $factura = null;
    $alertasStockBajo = [];

    if ($nuevoEstado === 'Aceptado' || $nuevoEstado === 'Entregado') {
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

        if ($ped) {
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
            $itemsFactura = $stmtD->fetchAll(PDO::FETCH_ASSOC);

            $subtotal = array_sum(array_column($itemsFactura, 'precio_unitario') !== []
                ? array_map(fn($i) => (float)$i['precio_unitario'] * (int)$i['cantidad'], $itemsFactura)
                : [0]);
            $descuento_total = array_sum(array_column($itemsFactura, 'descuento'));
            $total           = (float)($ped['total'] ?? 0);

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
                'items'           => $itemsFactura,
                'subtotal'        => round($subtotal, 2),
                'descuento_total' => round((float)$descuento_total, 2),
                'iva'             => 0,
                'total'           => round($total, 2)
            ];

            foreach ($itemsFactura as $item) {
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
        }
    }

    responder(200, [
        'success'            => true,
        'status'             => 'success',
        'message'            => 'Estado actualizado correctamente',
        'mensaje'            => "El pedido #$id_pedido ha sido actualizado a '$nuevoEstado' exitosamente.",
        'id_pedido'          => $id_pedido,
        'estado'             => $nuevoEstado,
        'estado_anterior'    => $estadoActual,
        'factura'            => $factura,
        'alertas_stock_bajo' => $alertasStockBajo
    ]);

} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responder(500, [
        'success' => false,
        'status'  => 'error',
        'message' => 'Error de base de datos al cambiar el estado del pedido: ' . $e->getMessage(),
        'mensaje' => 'Error de base de datos al cambiar el estado del pedido: ' . $e->getMessage()
    ]);
}
