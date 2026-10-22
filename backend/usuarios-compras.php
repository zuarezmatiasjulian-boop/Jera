<?php
// ============================================================
//  usuarios-compras.php — Endpoint para Clientes con Compras
//
//  GET:
//  Devuelve lista de usuarios agrupados que tienen pedidos aprobados/aceptados/entregados
//  (estado != 'Cancelado' AND estado != 'Pendiente'), con métricas acumuladas
//  y el desglose detallado de compras e ítems/sabores.
// ============================================================

$origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
header("Access-Control-Allow-Origin: $origin");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($method !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'mensaje' => 'Método no permitido. Utilice GET.'
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

require_once 'conexion.php';
require_once 'auth_helper.php';

// ─── Verificación de Seguridad y Rol Administrador ────────────
$usuario = verificarUsuarioAutenticado($pdo);

if (!$usuario) {
    // Verificación de respaldo mediante id_usuario
    $id_usuario = isset($_GET['id_usuario']) ? (int)$_GET['id_usuario'] : 0;
    if ($id_usuario > 0) {
        $stmtRol = $pdo->prepare("SELECT id_usuario, nombre, apellido, correo, rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
        $stmtRol->execute(['id' => $id_usuario]);
        $usuario = $stmtRol->fetch(PDO::FETCH_ASSOC);
    }
}

// Si se envió un token inválido o usuario no admin
if (!$usuario || $usuario['rol'] !== 'Administrador') {
    $tokenReq = obtenerTokenDeRequest();
    if ($tokenReq) {
        http_response_code(403);
        echo json_encode([
            'status'  => 'error',
            'mensaje' => 'Acceso denegado. Se requiere rol de Administrador.'
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }
}

try {
    // 1. Obtener todos los pedidos aprobados/aceptados/entregados junto a datos del cliente
    $stmtPedidos = $pdo->query("
        SELECT 
            u.id_usuario,
            u.nombre,
            u.apellido,
            u.correo,
            u.telefono,
            u.direccion,
            u.ciudad,
            p.id_pedido,
            p.fecha,
            p.total,
            p.estado,
            p.metodo_pago,
            p.alias_pago
        FROM usuarios u
        INNER JOIN pedidos p ON p.id_usuario = u.id_usuario
        WHERE p.estado != 'Cancelado' AND p.estado != 'Pendiente'
        ORDER BY p.fecha DESC
    ");
    $filasPedidos = $stmtPedidos->fetchAll(PDO::FETCH_ASSOC);

    if (empty($filasPedidos)) {
        http_response_code(200);
        echo json_encode([
            'status'         => 'success',
            'total_clientes' => 0,
            'clientes'       => []
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }

    // 2. Extraer IDs de pedidos para consultar detallepedido
    $idsPedidos = array_unique(array_column($filasPedidos, 'id_pedido'));
    $detallesPorPedido = [];

    if (!empty($idsPedidos)) {
        $inPlaceholders = implode(',', array_fill(0, count($idsPedidos), '?'));
        $stmtDetalles = $pdo->prepare("
            SELECT
                dp.id_pedido,
                dp.id_producto,
                dp.cantidad,
                dp.precio_unitario,
                dp.subtotal,
                dp.descuento,
                pr.nombre AS nombre_producto
            FROM detallepedido dp
            LEFT JOIN productos pr ON pr.id_producto = dp.id_producto
            WHERE dp.id_pedido IN ($inPlaceholders)
            ORDER BY dp.id_detalle_pedido ASC
        ");
        $stmtDetalles->execute(array_values($idsPedidos));
        $filasDetalles = $stmtDetalles->fetchAll(PDO::FETCH_ASSOC);

        foreach ($filasDetalles as $det) {
            $idPed = (int)$det['id_pedido'];
            if (!isset($detallesPorPedido[$idPed])) {
                $detallesPorPedido[$idPed] = [];
            }
            $detallesPorPedido[$idPed][] = [
                'id_producto'     => (int)$det['id_producto'],
                'nombre_producto' => $det['nombre_producto'] ?: ('Producto #' . $det['id_producto']),
                'cantidad'        => (int)$det['cantidad'],
                'precio_unitario' => (float)$det['precio_unitario'],
                'subtotal'        => (float)$det['subtotal'],
                'descuento'       => (float)$det['descuento']
            ];
        }
    }

    // 3. Agrupar compras por cliente
    $clientesMap = [];

    foreach ($filasPedidos as $row) {
        $idUser = (int)$row['id_usuario'];
        $idPed  = (int)$row['id_pedido'];
        $total  = (float)$row['total'];

        if (!isset($clientesMap[$idUser])) {
            $nombreCompleto = trim(($row['nombre'] ?? '') . ' ' . ($row['apellido'] ?? '')) ?: 'Cliente sin registrar';
            $clientesMap[$idUser] = [
                'id_usuario'      => $idUser,
                'nombre'          => $row['nombre'] ?? '',
                'apellido'        => $row['apellido'] ?? '',
                'nombre_completo' => $nombreCompleto,
                'correo'          => $row['correo'] ?? '',
                'telefono'        => $row['telefono'] ?? '',
                'direccion'       => $row['direccion'] ?? '',
                'ciudad'          => $row['ciudad'] ?? '',
                'total_compras'   => 0,
                'total_gastado'   => 0.0,
                'ultima_compra'   => $row['fecha'],
                'compras'         => []
            ];
        }

        $clientesMap[$idUser]['total_compras']++;
        $clientesMap[$idUser]['total_gastado'] += $total;

        $clientesMap[$idUser]['compras'][] = [
            'id_pedido'   => $idPed,
            'fecha'       => $row['fecha'],
            'total'       => $total,
            'estado'      => $row['estado'],
            'metodo_pago' => $row['metodo_pago'] ?? 'Efectivo',
            'alias_pago'  => $row['alias_pago'] ?? null,
            'items'       => $detallesPorPedido[$idPed] ?? []
        ];
    }

    // Ordenar clientes por mayor monto gastado (Top clientes)
    $clientesLista = array_values($clientesMap);
    usort($clientesLista, function($a, $b) {
        if ($b['total_gastado'] == $a['total_gastado']) {
            return $b['total_compras'] <=> $a['total_compras'];
        }
        return $b['total_gastado'] <=> $a['total_gastado'];
    });

    http_response_code(200);
    echo json_encode([
        'status'         => 'success',
        'total_clientes' => count($clientesLista),
        'clientes'       => $clientesLista
    ], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'mensaje' => 'Error al consultar la base de datos: ' . $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}
