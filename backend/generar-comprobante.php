<?php
// ============================================================
//  generar-comprobante.php — Comprobante / Presupuesto X Imprimible
//  Helados Jera
// ============================================================

require_once __DIR__ . '/conexion.php';

$id_pedido = (int)($_GET['id_pedido'] ?? $_GET['id'] ?? 0);

if ($id_pedido <= 0) {
    http_response_code(400);
    die('<div style="font-family:sans-serif;padding:30px;text-align:center;color:#b91c1c;"><h2>Error 400</h2><p>ID de pedido inválido o no especificado.</p></div>');
}

try {
    // 1. Obtener datos del pedido y del cliente
    $stmtPedido = $pdo->prepare("
        SELECT p.id_pedido, p.id_usuario, p.fecha, p.total, p.estado,
               p.metodo_pago, p.alias_pago,
               u.nombre, u.apellido, u.correo, u.telefono, u.cuil,
               u.direccion, u.ciudad
        FROM pedidos p
        LEFT JOIN usuarios u ON u.id_usuario = p.id_usuario
        WHERE p.id_pedido = :id
        LIMIT 1
    ");
    $stmtPedido->execute(['id' => $id_pedido]);
    $pedido = $stmtPedido->fetch(PDO::FETCH_ASSOC);

    if (!$pedido) {
        http_response_code(404);
        die('<div style="font-family:sans-serif;padding:30px;text-align:center;color:#b91c1c;"><h2>Error 404</h2><p>El pedido #' . htmlspecialchars((string)$id_pedido) . ' no fue encontrado en la base de datos.</p></div>');
    }

    // 2. Obtener detalle de productos
    $stmtDetalle = $pdo->prepare("
        SELECT dp.id_producto AS codigo,
               pr.nombre      AS descripcion,
               dp.cantidad,
               dp.precio_unitario,
               dp.descuento,
               dp.subtotal    AS importe
        FROM detallepedido dp
        JOIN productos pr ON pr.id_producto = dp.id_producto
        WHERE dp.id_pedido = :id
    ");
    $stmtDetalle->execute(['id' => $id_pedido]);
    $items = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

    $subtotal = 0;
    $descuento_total = 0;

    foreach ($items as $it) {
        $subtotal += ((float)$it['precio_unitario'] * (int)$it['cantidad']);
        $descuento_total += (float)$it['descuento'];
    }

    $total = (float)$pedido['total'];
    $numComprobante = str_pad((string)$id_pedido, 8, '0', STR_PAD_LEFT);
    $fechaEmision = !empty($pedido['fecha']) ? date('d/m/Y', strtotime($pedido['fecha'])) : date('d/m/Y');

    // Relleno mínimo de filas para diseño prolijo
    $minRows = 6;
    $fillerCount = max(0, $minRows - count($items));

} catch (Throwable $e) {
    http_response_code(500);
    die('<div style="font-family:sans-serif;padding:30px;text-align:center;color:#b91c1c;"><h2>Error 500</h2><p>Error en base de datos: ' . htmlspecialchars($e->getMessage()) . '</p></div>');
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Comprobante #<?= htmlspecialchars((string)$id_pedido) ?> — Helados Jera</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Code+Pro:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: #f1f5f9;
      color: #111827;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 12px;
      line-height: 1.4;
      padding: 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      min-height: 100vh;
    }

    /* Barra de herramientas superior */
    .top-actions-bar {
      width: 100%;
      max-width: 880px;
      background: #ffffff;
      padding: 12px 20px;
      border-radius: 12px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.06);
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border: 1px solid #e2e8f0;
    }
    .top-actions-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .top-badge-id {
      background: #dbeafe;
      color: #1e40af;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 13px;
    }
    .top-badge-status {
      background: #dcfce7;
      color: #166534;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
    }
    .top-actions-right {
      display: flex;
      gap: 10px;
    }
    .btn-action {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s ease;
      text-decoration: none;
    }
    .btn-print {
      background: #0284c7;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(2, 132, 199, 0.35);
    }
    .btn-print:hover {
      background: #0369a1;
      transform: translateY(-1px);
    }
    .btn-close {
      background: #e2e8f0;
      color: #334155;
    }
    .btn-close:hover {
      background: #cbd5e1;
    }

    /* ── Wrapper del Comprobante (Hoja A4) ── */
    .comprobante-wrapper {
      width: 100%;
      max-width: 880px;
      background: #ffffff;
      color: #111111;
      border: 2px solid #222222;
      box-shadow: 0 8px 30px rgba(0,0,0,0.12);
      display: flex;
      flex-direction: column;
      position: relative;
    }

    /* Encabezado */
    .comp-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      border-bottom: 2px solid #222222;
      min-height: 130px;
    }
    .comp-header-left {
      padding: 14px 18px;
      border-right: 1px solid #555555;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .comp-tipo-tag {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: #111;
    }
    .comp-emisor-sub {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 1px;
      color: #666;
      text-transform: uppercase;
    }
    .comp-emisor-info {
      margin-top: 8px;
    }
    .comp-emisor-nombre {
      font-size: 16px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #000;
    }
    .comp-emisor-info p {
      margin: 1px 0;
      color: #333;
      font-size: 11.5px;
    }

    /* Letra X Central */
    .comp-header-center {
      width: 130px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-right: 1px solid #555555;
      border-left: 1px solid #555555;
      background: #fafafa;
    }
    .comp-letra-grande {
      font-size: 72px;
      font-weight: 900;
      line-height: 1;
      font-family: 'Source Code Pro', monospace;
      border: 3px solid #111;
      width: 90px;
      height: 90px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }

    /* Columna Derecha */
    .comp-header-right {
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: flex-end;
      text-align: right;
    }
    .comp-num-label, .comp-fecha-label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #666;
    }
    .comp-num-valor {
      font-size: 16px;
      font-weight: 700;
      font-family: 'Source Code Pro', monospace;
      border: 1.5px solid #222;
      padding: 4px 12px;
      background: #f8fafc;
      letter-spacing: 2px;
      margin-top: 2px;
      display: inline-block;
    }
    .comp-fecha-valor {
      font-size: 13px;
      font-weight: 700;
      font-family: 'Source Code Pro', monospace;
      color: #222;
      margin-top: 2px;
    }
    .comp-cond-box {
      font-size: 11px;
      color: #444;
      margin-top: 2px;
    }

    /* Datos del Cliente */
    .comp-cliente {
      padding: 12px 18px;
      border-bottom: 1.5px solid #444;
      background: #fdfdfd;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .comp-cliente-row {
      display: flex;
      gap: 20px;
    }
    .comp-cliente-campo {
      display: flex;
      align-items: baseline;
      gap: 6px;
      flex: 1;
    }
    .comp-cliente-campo.wide {
      flex: 2;
    }
    .comp-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      white-space: nowrap;
      min-width: 65px;
    }
    .comp-valor {
      font-size: 12px;
      font-weight: 500;
      color: #111;
      border-bottom: 1px solid #cbd5e1;
      flex: 1;
      padding-bottom: 2px;
    }

    /* Tabla de Productos */
    .comp-productos {
      flex: 1;
      border-bottom: 1.5px solid #444;
    }
    .comp-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    .comp-table thead tr {
      background: #1e293b;
      color: #ffffff;
    }
    .comp-table thead th {
      padding: 8px 10px;
      text-align: center;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      border-right: 1px solid #475569;
    }
    .comp-table thead th:last-child {
      border-right: none;
    }
    .comp-table tbody td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    .comp-table tbody td:last-child {
      border-right: none;
    }
    .comp-row-alt {
      background: #f8fafc;
    }
    .comp-row-filler td {
      padding: 7px 10px;
      border-bottom: 1px solid #f1f5f9;
    }
    .col-cant    { width: 60px; text-align: center; font-weight: 600; }
    .col-cod     { width: 75px; text-align: center; font-family: 'Source Code Pro', monospace; color: #475569; }
    .col-desc    { text-align: left; font-weight: 600; }
    .col-precio  { width: 110px; text-align: right; font-family: 'Source Code Pro', monospace; }
    .col-dto     { width: 95px; text-align: right; font-family: 'Source Code Pro', monospace; color: #b91c1c; }
    .col-importe { width: 120px; text-align: right; font-family: 'Source Code Pro', monospace; font-weight: 700; }

    /* Pie del Comprobante */
    .comp-footer {
      display: flex;
      border-top: 2px solid #222;
      min-height: 120px;
    }
    .comp-footer-left {
      flex: 1;
      padding: 14px 18px;
      border-right: 1.5px solid #444;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .comp-footer-nota {
      font-size: 11px;
      color: #333;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .comp-footer-obs {
      color: #64748b;
      font-style: italic;
      font-size: 10px;
    }
    .comp-footer-saldo {
      margin-top: 10px;
      border-top: 1px dashed #cbd5e1;
      padding-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .comp-saldo-row {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 10.5px;
      color: #334155;
    }
    .comp-saldo-linea {
      color: #94a3b8;
      letter-spacing: 2px;
    }

    /* Totales */
    .comp-footer-right {
      width: 280px;
      padding: 14px 18px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      justify-content: center;
      background: #fafafa;
    }
    .comp-total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 3px 0;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
    }
    .comp-total-label {
      color: #64748b;
      font-size: 11px;
      text-transform: uppercase;
      font-weight: 600;
    }
    .comp-total-val {
      font-family: 'Source Code Pro', monospace;
      font-weight: 600;
      color: #111;
    }
    .comp-descuento { color: #b91c1c; }
    .comp-grand-total {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 2px solid #222 !important;
      border-bottom: none !important;
    }
    .comp-grand-total .comp-total-label {
      font-size: 14px;
      font-weight: 800;
      color: #111;
    }
    .comp-total-amount {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
    }

    /* Firmas */
    .comp-firmas {
      display: flex;
      justify-content: space-around;
      padding: 20px 32px 14px;
      border-top: 1px solid #cbd5e1;
      background: #ffffff;
    }
    .comp-firma-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      font-size: 10px;
      color: #64748b;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      flex: 1;
    }
    .comp-firma-linea {
      width: 180px;
      border-bottom: 1px dashed #64748b;
      margin-bottom: 2px;
    }

    /* Estilos para impresión */
    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }
      .top-actions-bar {
        display: none !important;
      }
      .comprobante-wrapper {
        border: 1.5px solid #000000 !important;
        box-shadow: none !important;
        max-width: 100% !important;
        width: 100% !important;
      }
      @page {
        size: A4 portrait;
        margin: 8mm;
      }
    }
  </style>
</head>
<body>

  <!-- Barra de Acciones Superior (oculta al imprimir) -->
  <div class="top-actions-bar">
    <div class="top-actions-left">
      <span class="top-badge-id">📦 Pedido #<?= htmlspecialchars((string)$id_pedido) ?></span>
      <span class="top-badge-status">Estado: <?= htmlspecialchars($pedido['estado'] ?? 'Aceptado') ?></span>
    </div>
    <div class="top-actions-right">
      <button class="btn-action btn-print" onclick="window.print()">
        🖨️ Imprimir / Guardar PDF
      </button>
      <button class="btn-action btn-close" onclick="window.close()">
        ✕ Cerrar
      </button>
    </div>
  </div>

  <!-- Contenedor Comprobante / Presupuesto X -->
  <div class="comprobante-wrapper">

    <!-- 1. ENCABEZADO -->
    <header class="comp-header">
      <div class="comp-header-left">
        <div class="comp-tipo-tag">PRESUPUESTO</div>
        <div class="comp-emisor-sub">DOCUMENTO NO VÁLIDO COMO FACTURA • ORIGINAL</div>
        <div class="comp-emisor-info">
          <p class="comp-emisor-nombre">HELADOS JERA</p>
          <p>Lomas de Zamora, Buenos Aires</p>
          <p>IVA: Responsable Inscripto</p>
        </div>
      </div>

      <div class="comp-header-center">
        <div class="comp-letra-grande">X</div>
      </div>

      <div class="comp-header-right">
        <div class="comp-num-box">
          <div class="comp-num-label">Nro. Comprobante</div>
          <div class="comp-num-valor">0002-<?= htmlspecialchars($numComprobante) ?></div>
        </div>
        <div class="comp-fecha-box">
          <div class="comp-fecha-label">Fecha de Emisión:</div>
          <div class="comp-fecha-valor"><?= htmlspecialchars($fechaEmision) ?></div>
        </div>
        <div class="comp-cond-box">
          <span>Condición IVA:</span>
          <strong>Consumidor Final</strong>
        </div>
      </div>
    </header>

    <!-- 2. DATOS DEL CLIENTE -->
    <section class="comp-cliente">
      <div class="comp-cliente-row">
        <div class="comp-cliente-campo wide">
          <span class="comp-label">Sr/es:</span>
          <span class="comp-valor"><?= htmlspecialchars(trim(($pedido['nombre'] ?? '') . ' ' . ($pedido['apellido'] ?? '')) ?: 'Cliente') ?></span>
        </div>
        <div class="comp-cliente-campo">
          <span class="comp-label">CUIT / DNI:</span>
          <span class="comp-valor"><?= htmlspecialchars($pedido['cuil'] ?: '—') ?></span>
        </div>
      </div>
      <div class="comp-cliente-row">
        <div class="comp-cliente-campo wide">
          <span class="comp-label">Dirección:</span>
          <span class="comp-valor"><?= htmlspecialchars($pedido['direccion'] ?: '—') ?></span>
        </div>
        <div class="comp-cliente-campo">
          <span class="comp-label">Localidad:</span>
          <span class="comp-valor"><?= htmlspecialchars($pedido['ciudad'] ?: '—') ?></span>
        </div>
      </div>
      <div class="comp-cliente-row">
        <div class="comp-cliente-campo">
          <span class="comp-label">Teléfono:</span>
          <span class="comp-valor"><?= htmlspecialchars($pedido['telefono'] ?: '—') ?></span>
        </div>
        <div class="comp-cliente-campo wide">
          <span class="comp-label">Correo:</span>
          <span class="comp-valor"><?= htmlspecialchars($pedido['correo'] ?: '—') ?></span>
        </div>
        <div class="comp-cliente-campo">
          <span class="comp-label">IVA:</span>
          <span class="comp-valor">Consumidor Final</span>
        </div>
      </div>
    </section>

    <!-- 3. TABLA DE PRODUCTOS -->
    <section class="comp-productos">
      <table class="comp-table">
        <thead>
          <tr>
            <th class="col-cant">Cant.</th>
            <th class="col-cod">Código</th>
            <th class="col-desc">Descripción</th>
            <th class="col-precio">P. Unitario</th>
            <th class="col-dto">Desc.</th>
            <th class="col-importe">Importe</th>
          </tr>
        </thead>
        <tbody>
          <?php if (!empty($items)): ?>
            <?php foreach ($items as $idx => $it): ?>
              <tr class="<?= $idx % 2 !== 0 ? 'comp-row-alt' : '' ?>">
                <td class="col-cant"><?= (int)$it['cantidad'] ?></td>
                <td class="col-cod"><?= htmlspecialchars((string)$it['codigo']) ?></td>
                <td class="col-desc"><?= htmlspecialchars(mb_strtoupper($it['descripcion'], 'UTF-8')) ?></td>
                <td class="col-precio">$<?= number_format((float)$it['precio_unitario'], 2, ',', '.') ?></td>
                <td class="col-dto">$<?= number_format((float)$it['descuento'], 2, ',', '.') ?></td>
                <td class="col-importe">$<?= number_format((float)$it['importe'], 2, ',', '.') ?></td>
              </tr>
            <?php endforeach; ?>
          <?php else: ?>
            <tr>
              <td class="col-cant">1</td>
              <td class="col-cod">#<?= htmlspecialchars((string)$id_pedido) ?></td>
              <td class="col-desc">PEDIDO #<?= htmlspecialchars((string)$id_pedido) ?></td>
              <td class="col-precio">$<?= number_format($total, 2, ',', '.') ?></td>
              <td class="col-dto">$0,00</td>
              <td class="col-importe">$<?= number_format($total, 2, ',', '.') ?></td>
            </tr>
          <?php endif; ?>

          <?php for ($i = 0; $i < $fillerCount; $i++): ?>
            <tr class="comp-row-filler">
              <td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>
            </tr>
          <?php endfor; ?>
        </tbody>
      </table>
    </section>

    <!-- 4. PIE Y TOTALES -->
    <footer class="comp-footer">
      <div class="comp-footer-left">
        <div class="comp-footer-nota">
          <p>
            <strong>Forma de Pago:</strong> <?= htmlspecialchars($pedido['metodo_pago'] ?? 'Efectivo') ?>
            <?php if (!empty($pedido['alias_pago'])): ?>
              — Alias: <em><?= htmlspecialchars($pedido['alias_pago']) ?></em>
            <?php endif; ?>
          </p>
          <p class="comp-footer-obs">Precios con IVA incluido. No válido como Factura Oficial.</p>
        </div>
        <div class="comp-footer-saldo">
          <div class="comp-saldo-row"><span>Baldes Entregados:</span><span class="comp-saldo-linea">___________</span></div>
          <div class="comp-saldo-row"><span>Baldes en el Cliente:</span><span class="comp-saldo-linea">___________</span></div>
        </div>
      </div>

      <div class="comp-footer-right">
        <div class="comp-total-row">
          <span class="comp-total-label">Subtotal:</span>
          <span class="comp-total-val">$<?= number_format($subtotal > 0 ? $subtotal : $total, 2, ',', '.') ?></span>
        </div>
        <?php if ($descuento_total > 0): ?>
          <div class="comp-total-row">
            <span class="comp-total-label">Descuento:</span>
            <span class="comp-total-val comp-descuento">- $<?= number_format($descuento_total, 2, ',', '.') ?></span>
          </div>
        <?php endif; ?>
        <div class="comp-total-row">
          <span class="comp-total-label">IVA:</span>
          <span class="comp-total-val">Incluido</span>
        </div>
        <div class="comp-total-row comp-grand-total">
          <span class="comp-total-label">TOTAL:</span>
          <span class="comp-total-val comp-total-amount">$<?= number_format($total, 2, ',', '.') ?></span>
        </div>
      </div>
    </footer>

    <!-- 5. FIRMAS -->
    <div class="comp-firmas">
      <div class="comp-firma-box">
        <div class="comp-firma-linea"></div>
        <span>Firma y Aclaración</span>
      </div>
      <div class="comp-firma-box">
        <div class="comp-firma-linea"></div>
        <span>Recibí Conforme</span>
      </div>
    </div>

  </div>

  <script>
    // Iniciar diálogo de impresión automáticamente al abrir en pestaña nueva
    window.addEventListener('load', () => {
      // Pequeño timeout para permitir que las fuentes web terminen de renderizarse
      setTimeout(() => {
        window.print();
      }, 350);
    });
  </script>
</body>
</html>
