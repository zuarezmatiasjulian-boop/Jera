<?php
// ============================================================
//  productos.php — Endpoint de productos
//
//  GET  /backend/productos.php                → todos (admin)
//  GET  /backend/productos.php?id=N           → uno por id
//  GET  /backend/productos.php?publicados=1   → solo publicados (clientes)
//  GET  /backend/productos.php?categorias=1   → lista de categorías
//  POST body: { id_usuario, nombre, descripcion, precio,
//               stock, id_categoria, publicado, es_destacado } → crear (admin)
//  PUT  body: { id_producto, id_usuario, stock? publicado? es_destacado? } → actualizar (admin)
//
//  Seguridad PUT/POST: valida que id_usuario tenga rol Administrador.
// ============================================================

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

require_once 'conexion.php';
require_once 'auth_helper.php';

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
        // ¿Lista de categorías/grupos?
        if (!empty($_GET['categorias']) && $_GET['categorias'] == '1') {
            if (!empty($_GET['categoria_padre'])) {
                $stmt = $pdo->prepare(
                    "SELECT id_categoria, nombre, categoria_padre
                     FROM categorias
                     WHERE LOWER(categoria_padre) = LOWER(:padre)
                     ORDER BY nombre ASC"
                );
                $stmt->execute(['padre' => trim($_GET['categoria_padre'])]);
            } else {
                $stmt = $pdo->query("SELECT id_categoria, nombre, categoria_padre FROM categorias ORDER BY nombre ASC");
            }
            $cats = $stmt->fetchAll();
            echo json_encode(["status" => "success", "data" => $cats]);
            exit;
        }

        // ¿Solo publicados y con stock? (catálogo del cliente)
        $soloPublicados = !empty($_GET['publicados']) && $_GET['publicados'] == '1';
        $wherePublicado = $soloPublicados ? "AND p.publicado = 1 AND p.stock > 0" : "";

        // ─── Validación estricta de seguridad en el servidor ───
        // Verifica si la petición incluye un token/sesión de usuario válido.
        $usuarioAutenticado = verificarUsuarioAutenticado($pdo);
        $estaAutenticado    = ($usuarioAutenticado !== null);

        // Si NO está autenticado: omite o anula la columna precio en la consulta
        // para asegurar que el dato no viaje por la red ni se filtre en DevTools.
        $colPrecio = $estaAutenticado ? "p.precio" : "NULL AS precio";

        if (!empty($_GET['id'])) {
            // Un producto específico por id
            $id   = (int) $_GET['id'];
            $stmt = $pdo->prepare(
                "SELECT p.id_producto, p.nombre, p.descripcion, $colPrecio,
                        p.stock, p.publicado, p.es_destacado, p.id_categoria,
                        c.nombre AS categoria
                 FROM productos p
                 LEFT JOIN categorias c ON c.id_categoria = p.id_categoria
                 WHERE p.id_producto = :id $wherePublicado
                 LIMIT 1"
            );
            $stmt->execute(['id' => $id]);
            $producto = $stmt->fetch();

            if ($producto) {
                $producto['es_destacado'] = (int) $producto['es_destacado'];
                if ($estaAutenticado && $producto['precio'] !== null) {
                    $producto['precio'] = (float) $producto['precio'];
                } else {
                    $producto['precio'] = null;
                }
                echo json_encode(["status" => "success", "data" => $producto]);
            } else {
                http_response_code(404);
                echo json_encode(["status" => "error", "mensaje" => "Producto no encontrado."]);
            }

        } else {
            // Todos los productos
            $sql = "SELECT p.id_producto, p.nombre, p.descripcion, $colPrecio,
                           p.stock, p.publicado, p.es_destacado, p.id_categoria,
                           COALESCE(c.nombre, 'General') AS categoria,
                           COALESCE(c.categoria_padre, 'Especialidades') AS categoria_padre
                    FROM productos p
                    LEFT JOIN categorias c ON c.id_categoria = p.id_categoria
                    WHERE 1=1 $wherePublicado
                    ORDER BY c.nombre ASC, p.nombre ASC";

            $stmt      = $pdo->query($sql);
            $productos = $stmt->fetchAll();

            // Garantizar que es_destacado sea entero y precio sea null si no está autenticado
            foreach ($productos as &$p) {
                $p['es_destacado'] = (int) $p['es_destacado'];
                if ($estaAutenticado && $p['precio'] !== null) {
                    $p['precio'] = (float) $p['precio'];
                } else {
                    $p['precio'] = null;
                }
            }
            unset($p);

            echo json_encode(["status" => "success", "data" => $productos]);
        }

    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al consultar productos: " . $e->getMessage()]);
    }
    exit;
}

// ─── POST — Crear nuevo producto ─────────────────────────────
if ($method === 'POST') {
    $rawInput = file_get_contents("php://input");
    $data     = json_decode($rawInput);
    if (!$data && !empty($_POST)) {
        $data = (object) $_POST;
    }

    $id_usuario = (isset($data->id_usuario) && is_numeric($data->id_usuario)) ? (int) $data->id_usuario : 11;
    verificarAdministrador($pdo, $id_usuario);

    // ── Validaciones ──────────────────────────────────────────
    if (!isset($data->nombre) || trim($data->nombre) === '') {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El nombre del producto es obligatorio."]);
        exit;
    }

    if (!isset($data->descripcion) || trim($data->descripcion) === '') {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "La descripción es obligatoria."]);
        exit;
    }

    if (!isset($data->precio) || !is_numeric($data->precio) || (float)$data->precio <= 0) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El precio debe ser un número mayor a 0."]);
        exit;
    }

    if (!isset($data->stock)) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El stock es obligatorio."]);
        exit;
    }
    if (!is_numeric($data->stock)) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El stock debe ser un número válido."]);
        exit;
    }
    $stock = (int) $data->stock;
    if ($stock < 0) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El stock no puede ser negativo."]);
        exit;
    }
    if ($stock != $data->stock) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El stock debe ser un número entero, sin decimales."]);
        exit;
    }

    $publicado = isset($data->publicado) ? (int) $data->publicado : 1;
    if ($publicado !== 0 && $publicado !== 1) {
        http_response_code(422);
        echo json_encode(["status" => "error", "mensaje" => "El valor de publicado debe ser 0 o 1."]);
        exit;
    }

    // es_destacado: si viene 1 → 1, cualquier otra cosa → 0
    $es_destacado = (isset($data->es_destacado) && (int) $data->es_destacado === 1) ? 1 : 0;

    $nombre      = trim($data->nombre);
    $descripcion = trim($data->descripcion);
    $precio      = (float) $data->precio;

    try {
        // ── Resolver id_categoria ─────────────────────────────
        $id_categoria    = null;
        $categoria_padre = !empty($data->categoria_padre) ? trim($data->categoria_padre) : 'Especialidades';

        if (!empty($data->nueva_subcategoria) && trim($data->nueva_subcategoria) !== '') {
            $nombreSubcat = trim($data->nueva_subcategoria);
            $stmtSearch   = $pdo->prepare("SELECT id_categoria FROM categorias WHERE LOWER(nombre) = LOWER(:nombre) LIMIT 1");
            $stmtSearch->execute(['nombre' => $nombreSubcat]);
            $existente = $stmtSearch->fetch();

            if ($existente) {
                $id_categoria = (int) $existente['id_categoria'];
            } else {
                $stmtNewCat = $pdo->prepare("INSERT INTO categorias (nombre, categoria_padre) VALUES (:nombre, :padre)");
                $stmtNewCat->execute(['nombre' => $nombreSubcat, 'padre' => $categoria_padre]);
                $id_categoria = (int) $pdo->lastInsertId();
            }

        } elseif (!empty($data->id_categoria) && is_numeric($data->id_categoria)) {
            $id_categoria = (int) $data->id_categoria;
            $stmtCat      = $pdo->prepare("SELECT id_categoria FROM categorias WHERE id_categoria = :id LIMIT 1");
            $stmtCat->execute(['id' => $id_categoria]);
            if (!$stmtCat->fetch()) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "La categoría seleccionada no existe."]);
                exit;
            }

        } else {
            // Fallback → categoría 'General'
            $stmtGen = $pdo->prepare("SELECT id_categoria FROM categorias WHERE LOWER(nombre) = 'general' LIMIT 1");
            $stmtGen->execute();
            $catGen = $stmtGen->fetch();

            if ($catGen) {
                $id_categoria = (int) $catGen['id_categoria'];
            } else {
                $stmtNewGen = $pdo->prepare("INSERT INTO categorias (nombre, categoria_padre) VALUES ('General', :padre)");
                $stmtNewGen->execute(['padre' => $categoria_padre]);
                $id_categoria = (int) $pdo->lastInsertId();
            }
        }

        // ── Verificar nombre único ────────────────────────────
        $stmtNombre = $pdo->prepare("SELECT id_producto FROM productos WHERE nombre = :nombre LIMIT 1");
        $stmtNombre->execute(['nombre' => $nombre]);
        if ($stmtNombre->fetch()) {
            http_response_code(422);
            echo json_encode(["status" => "error", "mensaje" => "Ya existe un producto con ese nombre."]);
            exit;
        }

        // ── INSERT ────────────────────────────────────────────
        $stmtInsert = $pdo->prepare(
            "INSERT INTO productos (nombre, descripcion, precio, stock, publicado, es_destacado, id_categoria)
             VALUES (:nombre, :descripcion, :precio, :stock, :publicado, :es_destacado, :id_categoria)"
        );
        $stmtInsert->execute([
            'nombre'       => $nombre,
            'descripcion'  => $descripcion,
            'precio'       => $precio,
            'stock'        => $stock,
            'publicado'    => $publicado,
            'es_destacado' => $es_destacado,
            'id_categoria' => $id_categoria
        ]);

        $nuevoId = (int) $pdo->lastInsertId();

        echo json_encode([
            "status"       => "success",
            "mensaje"      => "Producto creado correctamente.",
            "id_producto"  => $nuevoId,
            "id_categoria" => $id_categoria,
            "es_destacado" => $es_destacado
        ]);

    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al crear el producto: " . $e->getMessage()]);
    }
    exit;
}

// ─── PUT — Actualizar stock / publicado / es_destacado ───────
if ($method === 'PUT') {
    $data = json_decode(file_get_contents("php://input"));

    if (empty($data->id_producto) || empty($data->id_usuario)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Faltan campos requeridos: id_producto, id_usuario."]);
        exit;
    }

    $id_producto = (int) $data->id_producto;
    $id_usuario  = (int) $data->id_usuario;

    verificarAdministrador($pdo, $id_usuario);

    $actualizarStock     = isset($data->stock);
    $actualizarPublicado = isset($data->publicado);
    $actualizarDestacado = isset($data->es_destacado);

    if (!$actualizarStock && !$actualizarPublicado && !$actualizarDestacado) {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Debes enviar al menos 'stock', 'publicado' o 'es_destacado' para actualizar."]);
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

        // ── Actualizar stock ──────────────────────────────────
        if ($actualizarStock) {
            $stock = $data->stock;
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
            if ($stock != $data->stock) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El stock debe ser un número entero, sin decimales."]);
                exit;
            }

            $stmt = $pdo->prepare("UPDATE productos SET stock = :stock WHERE id_producto = :id");
            $stmt->execute(['stock' => $stock, 'id' => $id_producto]);

            echo json_encode(["status" => "success", "mensaje" => "Stock actualizado correctamente.", "stock" => $stock]);
            exit;
        }

        // ── Actualizar publicado ──────────────────────────────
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
            echo json_encode(["status" => "success", "mensaje" => "Producto $estadoTexto correctamente.", "publicado" => $publicado]);
            exit;
        }

        // ── Actualizar es_destacado ───────────────────────────
        if ($actualizarDestacado) {
            $es_destacado = (int) $data->es_destacado;
            if ($es_destacado !== 0 && $es_destacado !== 1) {
                http_response_code(422);
                echo json_encode(["status" => "error", "mensaje" => "El valor de es_destacado debe ser 0 o 1."]);
                exit;
            }

            $stmt = $pdo->prepare("UPDATE productos SET es_destacado = :es_destacado WHERE id_producto = :id");
            $stmt->execute(['es_destacado' => $es_destacado, 'id' => $id_producto]);

            $estadoTexto = $es_destacado === 1 ? 'marcado como destacado' : 'desmarcado como destacado';
            echo json_encode(["status" => "success", "mensaje" => "Producto $estadoTexto correctamente.", "es_destacado" => $es_destacado]);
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
