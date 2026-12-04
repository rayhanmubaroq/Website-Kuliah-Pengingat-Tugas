<?php
require_once __DIR__ . '/../includes/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Method tidak didukung'], 405);

$uid = user_id();
$pdo = db();

$d = body();
require_fields($d, ['session_id', 'status']);
$sessionId = (int)$d['session_id'];
$status = $d['status'];
if ($sessionId <= 0) json_out(['error' => 'session_id tidak valid'], 422);
if (!in_array($status, ['Hadir', 'Izin', 'Alpa'], true)) json_out(['error' => 'Status kehadiran tidak valid'], 422);

$s = $pdo->prepare('SELECT 1 FROM course_sessions s JOIN courses c ON c.id = s.course_id
                    WHERE s.id = ? AND c.user_id = ?');
$s->execute([$sessionId, $uid]);
if (!$s->fetchColumn()) json_out(['error' => 'Sesi kuliah tidak ditemukan'], 404);

$pdo->beginTransaction();
try {
    $s = $pdo->prepare('SELECT status FROM session_attendance WHERE session_id = ? FOR UPDATE');
    $s->execute([$sessionId]);
    $previous = $s->fetchColumn();

    $s = $pdo->prepare('INSERT INTO session_attendance (session_id, status) VALUES (?, ?)
                        ON DUPLICATE KEY UPDATE status = VALUES(status)');
    $s->execute([$sessionId, $status]);
    if ($previous === false || $previous !== $status) {
        record_activity($pdo, $uid, 'attendance_recorded');
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

json_out(['session_id' => $sessionId, 'status' => $status]);
