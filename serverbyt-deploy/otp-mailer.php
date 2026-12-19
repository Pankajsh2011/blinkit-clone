<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, x-api-key');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['sent' => false, 'error' => 'Method not allowed']);
    exit;
}

$expectedKey = 'freshtokry-secret-key-2026';
$apiKey = $_SERVER['HTTP_X_API_KEY'] ?? '';
if ($apiKey !== $expectedKey) {
    http_response_code(401);
    echo json_encode(['sent' => false, 'error' => 'Unauthorized']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);

$to = trim($data['to'] ?? '');
$bcc = trim($data['bcc'] ?? '');
$subject = trim($data['subject'] ?? 'FreshTokry Verification Code');
$html = $data['html'] ?? '';
$fromEmail = trim($data['from'] ?? 'info@freshtokry.com');
$appName = trim($data['appName'] ?? 'FreshTokry');

if (!filter_var($to, FILTER_VALIDATE_EMAIL) || empty($html)) {
    http_response_code(400);
    echo json_encode(['sent' => false, 'error' => 'Valid "to" email and "html" are required']);
    exit;
}

$headers = [
    'MIME-Version: 1.0',
    'Content-type: text/html; charset=UTF-8',
    'From: ' . $appName . ' <' . $fromEmail . '>',
    'Reply-To: ' . $fromEmail
];

if (!empty($bcc) && filter_var($bcc, FILTER_VALIDATE_EMAIL) && strtolower($bcc) !== strtolower($to)) {
    $headers[] = 'Bcc: ' . $bcc;
}

$ok = @mail($to, $subject, $html, implode("\r\n", $headers), '-f' . $fromEmail);

if ($ok) {
    echo json_encode(['sent' => true, 'via' => 'serverbyt-php']);
} else {
    http_response_code(502);
    echo json_encode(['sent' => false, 'error' => 'PHP mail() failed on server']);
}
