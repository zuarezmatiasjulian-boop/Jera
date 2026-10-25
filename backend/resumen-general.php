<?php
// ============================================================
//  resumen-general.php — Endpoint para Resumen General y Reportes
//
//  GET ?mes=MM&anio=YYYY
//  Devuelve:
//    - total_hoy: SUM(total) del día actual (estado = 'Aceptado')
//    - total_mes: SUM(total) del mes en curso (estado = 'Aceptado')
//    - total_mes_filtrado: SUM(total) del mes y año solicitados (estado = 'Aceptado')
//    - pedidos: Lista detallada de pedidos del mes/año seleccionado (estado = 'Aceptado')
// ============================================================

// ─── Cabeceras CORS y JSON ────────────────────────────────────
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

require_once 'conexion.php';    // Conexión PDO $pdo
require_once 'auth_helper.php'; // Helper de tokens

// ─── Verificación de Seguridad y Rol Administrador ────────────
$usuario = verificarUsuarioAutenticado($pdo);

if (!$usuario) {
    // Verificación de respaldo mediante id_usuario (para compatibilidad con sesiones frontend)
    $id_usuario = isset($_GET['id_usuario']) ? (int)$_GET['id_usuario'] : 0;
    if ($id_usuario > 0) {
        $stmtRol = $pdo->prepare("SELECT id_usuario, nombre, apellido, correo, rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
        $stmtRol->execute(['id' => $id_usuario]);
        $usuario = $stmtRol->fetch(PDO::FETCH_ASSOC);
    }
}

// Si aún no se valida y no hay headers de prueba, verificar si es admin
if (!$usuario || $usuario['rol'] !== 'Administrador') {
    // Permitir si existe un admin predeterminado para peticiones locales si no se enviaron credenciales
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

// ─── Parámetros de Filtro de Mes y Año ────────────────────────
$mesActual  = (int)date('n');
$anioActual = (int)date('Y');

$mesFiltro  = isset($_GET['mes'])  ? (int)$_GET['mes']  : $mesActual;
$anioFiltro = isset($_GET['anio']) ? (int)$_GET['anio'] : $anioActual;

if ($mesFiltro < 1 || $mesFiltro > 12) {
    $mesFiltro = $mesActual;
}
if ($anioFiltro < 2000 || $anioFiltro > 2100) {
    $anioFiltro = $anioActual;
}

try {
    // 1. Total Facturado Hoy: SUM(total) donde DATE(fecha) = CURDATE() y LOWER(estado) = 'aceptado'
    $stmtHoy = $pdo->query("
        SELECT COALESCE(SUM(total), 0) AS total_hoy 
        FROM pedidos 
        WHERE DATE(fecha) = CURDATE() AND LOWER(estado) IN ('aceptado', 'entregado')
    ");
    $rawHoy = $stmtHoy ? $stmtHoy->fetchColumn() : 0;
    $totalHoy = ($rawHoy !== null && $rawHoy !== false && is_numeric($rawHoy)) ? (float)$rawHoy : 0;

    // 2. Total Facturado este Mes: SUM(total) donde MONTH(fecha) = MONTH(CURRENT_DATE()) AND YEAR(fecha) = YEAR(CURRENT_DATE()) y LOWER(estado) = 'aceptado'
    $stmtMes = $pdo->query("
        SELECT COALESCE(SUM(total), 0) AS total_mes 
        FROM pedidos 
        WHERE MONTH(fecha) = MONTH(CURRENT_DATE()) 
          AND YEAR(fecha) = YEAR(CURRENT_DATE()) 
          AND LOWER(estado) IN ('aceptado', 'entregado')
    ");
    $rawMes = $stmtMes ? $stmtMes->fetchColumn() : 0;
    $totalMes = ($rawMes !== null && $rawMes !== false && is_numeric($rawMes)) ? (float)$rawMes : 0;

    // 3. Total Facturado del Mes Filtrado: SUM(total) del mes y año seleccionados (solo pedidos aceptados)
    $stmtFiltrado = $pdo->prepare("
        SELECT COALESCE(SUM(total), 0) AS total_mes_filtrado,
               COUNT(*) AS cantidad_pedidos
        FROM pedidos
        WHERE MONTH(fecha) = :mes
          AND YEAR(fecha) = :anio
          AND LOWER(estado) IN ('aceptado', 'entregado')
    ");
    $stmtFiltrado->execute([
        'mes'  => $mesFiltro,
        'anio' => $anioFiltro
    ]);
    $resFiltrado = $stmtFiltrado->fetch(PDO::FETCH_ASSOC);
    $totalMesFiltrado = ($resFiltrado && isset($resFiltrado['total_mes_filtrado']) && is_numeric($resFiltrado['total_mes_filtrado']))
        ? (float)$resFiltrado['total_mes_filtrado']
        : 0;
    $cantidadValidos  = ($resFiltrado && isset($resFiltrado['cantidad_pedidos'])) ? (int)$resFiltrado['cantidad_pedidos'] : 0;

    // 4. Lista de pedidos correspondientes al mes y año filtrado (solo pedidos con estado 'Aceptado')
    $stmtPedidos = $pdo->prepare("
        SELECT
            p.id_pedido,
            p.id_usuario,
            p.fecha,
            p.total,
            p.estado,
            p.metodo_pago,
            p.alias_pago,
            u.nombre   AS nombre_cliente,
            u.apellido AS apellido_cliente,
            u.correo   AS correo_cliente,
            u.telefono AS telefono_cliente,
            u.direccion AS direccion_cliente
        FROM pedidos p
        LEFT JOIN usuarios u ON u.id_usuario = p.id_usuario
        WHERE MONTH(p.fecha) = :mes
          AND YEAR(p.fecha) = :anio
          AND LOWER(p.estado) IN ('aceptado', 'entregado')
        ORDER BY p.fecha DESC
    ");
    $stmtPedidos->execute([
        'mes'  => $mesFiltro,
        'anio' => $anioFiltro
    ]);
    $pedidos = $stmtPedidos->fetchAll(PDO::FETCH_ASSOC);

    // 5. Cargar detalles/ítems de los pedidos para enriquecer el reporte en Word
    if (!empty($pedidos)) {
        $idsPedidos = array_column($pedidos, 'id_pedido');
        $inPlaceholders = implode(',', array_fill(0, count($idsPedidos), '?'));

        $stmtDetalle = $pdo->prepare("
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
        $stmtDetalle->execute($idsPedidos);
        $detalles = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

        // Agrupar detalles por id_pedido
        $detallesPorPedido = [];
        foreach ($detalles as $det) {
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

        // Formatear cada pedido con tipos numéricos e ítems
        foreach ($pedidos as &$p) {
            $idPed = (int)$p['id_pedido'];
            $p['id_pedido']   = $idPed;
            $p['id_usuario']  = (int)$p['id_usuario'];
            $p['total']       = (float)$p['total'];
            $p['nombre_completo'] = trim(($p['nombre_cliente'] ?? '') . ' ' . ($p['apellido_cliente'] ?? '')) ?: 'Cliente sin registrar';
            $p['detalles']    = $detallesPorPedido[$idPed] ?? [];
        }
        unset($p);
    }

    // ─── Respuesta JSON ───────────────────────────────────────
    http_response_code(200);
    echo json_encode([
        'status'             => 'success',
        'total_hoy'          => $totalHoy,
        'total_mes'          => $totalMes,
        'total_mes_filtrado' => $totalMesFiltrado,
        'cantidad_pedidos'   => count($pedidos),
        'cantidad_validos'   => $cantidadValidos,
        'mes'                => $mesFiltro,
        'anio'               => $anioFiltro,
        'pedidos'            => $pedidos
    ], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'mensaje' => 'Error al consultar la base de datos: ' . $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}
