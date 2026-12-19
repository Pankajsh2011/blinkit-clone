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

function sendViaStackmailSmtp($to, $bcc, $fromEmail, $appName, $subject, $html) {
    $host = 'ssl://smtp.stackmail.com';
    $port = 465;
    $user = 'info@freshtokry.com';
    $pass = 'freshtokry@supu';

    $sock = @stream_socket_client("$host:$port", $errno, $errstr, 8);
    if (!$sock) return [false, "Connect failed: $errstr"];

    $read = function() use ($sock) {
        $out = '';
        while ($line = fgets($sock, 515)) {
            $out .= $line;
            if (substr($line, 3, 1) === ' ') break;
        }
        return $out;
    };
    $cmd = function($c) use ($sock, $read) {
        fwrite($sock, $c . "\r\n");
        return $read();
    };

    $read();
    $cmd('EHLO freshtokry.com');
    $authRes = $cmd('AUTH LOGIN');
    if (strpos($authRes, '334') !== 0) { fclose($sock); return [false, $authRes]; }
    $cmd(base64_encode($user));
    $passRes = $cmd(base64_encode($pass));
    if (strpos($passRes, '235') !== 0) { fclose($sock); return [false, $passRes]; }

    $cmd("MAIL FROM:<$fromEmail>");
    $cmd("RCPT TO:<$to>");
    if (!empty($bcc) && filter_var($bcc, FILTER_VALIDATE_EMAIL) && strtolower($bcc) !== strtolower($to)) {
        $cmd("RCPT TO:<$bcc>");
    }

    $dataRes = $cmd('DATA');
    if (strpos($dataRes, '354') !== 0) { fclose($sock); return [false, $dataRes]; }

    $msgHeaders = [
        "Date: " . date('r'),
        "From: $appName <$fromEmail>",
        "To: <$to>",
        "Reply-To: $fromEmail",
        "Subject: =?UTF-8?B?" . base64_encode($subject) . "?=",
        "MIME-Version: 1.0",
        "Content-Type: text/html; charset=UTF-8",
    ];
    $body = implode("\r\n", $msgHeaders) . "\r\n\r\n" . str_replace("\n.", "\n..", $html) . "\r\n.";
    $sendRes = $cmd($body);
    $cmd('QUIT');
    fclose($sock);

    return [strpos($sendRes, '250') === 0, $sendRes];
}

[$smtpOk, $smtpDetail] = sendViaStackmailSmtp($to, $bcc, $fromEmail, $appName, $subject, $html);
if ($smtpOk) {
    echo json_encode(['sent' => true, 'via' => 'serverbyt-smtp']);
    exit;
}

// Fallback to PHP mail()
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
    echo json_encode(['sent' => true, 'via' => 'serverbyt-php', 'smtpNote' => $smtpDetail]);
} else {
    http_response_code(502);
    echo json_encode(['sent' => false, 'error' => $smtpDetail ?: 'Mail send failed']);
}
