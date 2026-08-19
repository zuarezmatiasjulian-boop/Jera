<?php
// Helper de Seguridad Backend — Verificación de Rol de Administrador

function verificarRolAdmin($pdo, $idUsuario) {
    if (empty($idUsuario)) {
        http_response_code(401);
        echo json_encode([
            "status"  => "error",
            "mensaje" => "Acceso no autorizado. Debe iniciar sesión."
        ]);
        exit;
    }

    $stmt = $pdo->prepare("SELECT rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
    $stmt->execute(['id' => $idUsuario]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user || $user['rol'] !== 'Administrador') {
        http_response_code(403);
        echo json_encode([
            "status"  => "error",
            "mensaje" => "Acceso denegado. Se requieren permisos de Administrador."
        ]);
        exit;
    }

    return true;
}
?>
