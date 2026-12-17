<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

require_once 'conexion.php';

try {
    $stmt = $pdo->query("SELECT DATABASE() as db_actual");
    $row  = $stmt->fetch();

    echo json_encode([
        "status"        => "ok",
        "mensaje"       => "Conexion exitosa con MySQL",
        "base_de_datos" => $row["db_actual"],
        "host"          => "localhost",
        "usuario"       => "root"
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "status"  => "error",
        "mensaje" => "Error de conexion: " . $e->getMessage()
    ]);
}
?>
f