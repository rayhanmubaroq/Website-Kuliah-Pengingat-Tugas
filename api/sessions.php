<?php
// Data kalender: GET ?from=2026-11-01&to=2026-12-12
require_once __DIR__ . '/../includes/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method tidak didukung'], 405);

$from = $_GET['from'] ?? '';
$to   = $_GET['to']   ?? $from;
if (!valid_date($from) || !valid_date($to)) json_out(['error' => 'Parameter from/to harus YYYY-MM-DD'], 422);

$uid = user_id();
$pdo = db();
$now = new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta'));

$pdo->beginTransaction();
try {
    $s = $pdo->prepare('SELECT s.id AS session_id, TIMESTAMP(s.tanggal, c.jam) AS scheduled_at
                        FROM course_sessions s
                        JOIN courses c ON c.id = s.course_id
                        LEFT JOIN session_attendance a ON a.session_id = s.id
                        WHERE c.user_id = ? AND a.session_id IS NULL
                          AND TIMESTAMP(s.tanggal, c.jam) < ?');
    $s->execute([$uid, $now->format('Y-m-d H:i:s')]);
    $missing = $s->fetchAll();

    $insert = $pdo->prepare('INSERT IGNORE INTO session_attendance (session_id, status)
                             VALUES (?, ?)');
    foreach ($missing as $session) {
        $insert->execute([$session['session_id'], 'Alpa']);
        if ($insert->rowCount() > 0) {
            record_activity($pdo, $uid, 'attendance_recorded', $session['scheduled_at']);
        }
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

$s = $pdo->prepare("SELECT s.id AS session_id, s.tanggal, s.pertemuan_ke,
                           c.id AS course_id, c.kode_matkul, c.nama_matkul, c.dosen, c.jam, c.ruangan,
                           (n.id IS NOT NULL) AS has_note, a.status AS attendance_status
                    FROM course_sessions s
                    JOIN courses c ON c.id = s.course_id
                    LEFT JOIN lecture_notes n ON n.session_id = s.id
                    LEFT JOIN session_attendance a ON a.session_id = s.id
                    WHERE c.user_id = ? AND s.tanggal BETWEEN ? AND ?
                    ORDER BY s.tanggal, c.jam");
$s->execute([$uid, $from, $to]);
$rows = $s->fetchAll();
foreach ($rows as &$r) $r['has_note'] = (bool)$r['has_note'];
json_out($rows);
