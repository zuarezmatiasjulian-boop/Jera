<?php
// ============================================================
//  auth_helper.php — Helper de autenticación basada en Tokens
//  Maneja la generación y verificación de tokens criptográficos
//  para proteger datos sensibles (como precios de productos).
// ============================================================

// Clave secreta del servidor para la firma HMAC-SHA256 de los tokens.
if (!defined('AUTH_SECRET_KEY')) {
    define('AUTH_SECRET_KEY', 'Jera_Heladeria_Secret_Key_2026_Secure_Auth_Token_!*#99');
}

/**
 * Codifica datos en formato Base64 URL-safe (sin caracteres + / =)
 */
function base64UrlEncode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

/**
 * Decodifica datos desde formato Base64 URL-safe
 */
function base64UrlDecode(string $data): string {
    return base64_decode(str_pad(strtr($data, '-_', '+/'), strlen($data) % 4, '=', STR_PAD_RIGHT));
}

/**
 * Genera un token firmado con HMAC-SHA256 para el usuario autenticado.
 * Expira en 30 días.
 */
function generarTokenAuth(int $id_usuario, string $correo, string $rol): string {
    $header = base64UrlEncode(json_encode([
        'alg' => 'HS256',
        'typ' => 'JWT'
    ]));

    $payload = base64UrlEncode(json_encode([
        'id_usuario' => $id_usuario,
        'correo'     => $correo,
        'rol'        => $rol,
        'iat'        => time(),
        'exp'        => time() + (86400 * 30) // 30 días de vigencia
    ]));

    $signature = base64UrlEncode(hash_hmac('sha256', "$header.$payload", AUTH_SECRET_KEY, true));

    return "$header.$payload.$signature";
}

/**
 * Extrae el token de autenticación desde los encabezados HTTP o parámetros de la petición.
 * Compatible con Apache, Nginx, PHP CLI y diferentes configuraciones de servidor.
 */
function obtenerTokenDeRequest(): ?string {
    // 1. Encabezado Authorization estándar
    $authHeader = null;
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (!empty($headers['Authorization'])) {
            $authHeader = $headers['Authorization'];
        } elseif (!empty($headers['authorization'])) {
            $authHeader = $headers['authorization'];
        }
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (!empty($headers['Authorization'])) {
            $authHeader = $headers['Authorization'];
        } elseif (!empty($headers['authorization'])) {
            $authHeader = $headers['authorization'];
        }
    }

    if ($authHeader && preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
        return trim($matches[1]);
    }

    // 2. Encabezado alternativo X-Auth-Token
    if (!empty($_SERVER['HTTP_X_AUTH_TOKEN'])) {
        return trim($_SERVER['HTTP_X_AUTH_TOKEN']);
    }

    // 3. Fallback mediante query param 'token' (útil para pruebas o SSE)
    if (!empty($_GET['token'])) {
        return trim($_GET['token']);
    }

    return null;
}

/**
 * Verifica si la petición actual incluye un token válido y no expirado,
 * comprobando criptográficamente la firma y validando la existencia del usuario en la BD.
 *
 * @param PDO $pdo Conexión a la base de datos
 * @return array|null Datos del usuario autenticado si es válido, o null si no está autenticado
 */
function verificarUsuarioAutenticado(PDO $pdo): ?array {
    $token = obtenerTokenDeRequest();
    if (!$token) {
        return null;
    }

    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }

    list($headerB64, $payloadB64, $signatureB64) = $parts;

    // Validación estricta de la firma con hash_equals para evitar ataques de temporización
    $expectedSignature = base64UrlEncode(hash_hmac('sha256', "$headerB64.$payloadB64", AUTH_SECRET_KEY, true));
    if (!hash_equals($expectedSignature, $signatureB64)) {
        return null;
    }

    $payloadJson = base64UrlDecode($payloadB64);
    $payload = json_decode($payloadJson, true);
    if (!$payload || !is_array($payload)) {
        return null;
    }

    // Validación de expiración
    if (isset($payload['exp']) && time() > $payload['exp']) {
        return null;
    }

    if (empty($payload['id_usuario'])) {
        return null;
    }

    // Validación estricta contra la base de datos
    try {
        $stmt = $pdo->prepare("SELECT id_usuario, nombre, apellido, correo, rol FROM usuarios WHERE id_usuario = :id LIMIT 1");
        $stmt->execute(['id' => (int)$payload['id_usuario']]);
        $usuario = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$usuario) {
            return null;
        }   


        return $usuario;
    } catch (\Exception $e) {
        return null;
    }
}
