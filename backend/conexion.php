<?php
// Configuración de conexión para tu servidor local XAMPP / Laragon
$host = '127.0.0.1';
$user = 'root';
$pass = '';
$charset = 'utf8mb4';

$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    // Intentar conectar a 'heladeriajera'
    $dsn = "mysql:host=$host;dbname=heladeriajera;charset=$charset";
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    try {
        // Fallback a 'heladeria'
        $dsnAlt = "mysql:host=$host;dbname=heladeria;charset=$charset";
        $pdo = new PDO($dsnAlt, $user, $pass, $options);
    } catch (\PDOException $e2) {
        // Responder siempre en JSON limpio para evitar errores de parseo en Angular
        header("Access-Control-Allow-Origin: *");
        header("Content-Type: application/json; charset=UTF-8");
        http_response_code(500);
        echo json_encode([
            "status"  => "error",
            "mensaje" => "No se pudo conectar con MySQL. Asegúrate de presionar START en MySQL dentro de XAMPP Control Panel."
        ]);
        exit;
    }
}
?>