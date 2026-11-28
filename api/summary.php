<?php
// Ringkasan untuk kartu di Dashboard
require_once __DIR__ . '/../includes/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method tidak didukung'], 405);

$pdo = db();
$uid = user_id();

function count_of(PDO $pdo, string $sql, array $p): int {
    $s = $pdo->prepare($sql);
    $s->execute($p);
    return (int)$s->fetchColumn();
}

json_out([
    // jumlah mata kuliah yang jadwalnya jatuh pada hari ini
    'matkul_hari_ini' => count_of($pdo,
        'SELECT COUNT(*) FROM course_sessions s JOIN courses c ON c.id = s.course_id
         WHERE c.user_id = ? AND s.tanggal = CURDATE()', [$uid]),
    // tugas belum selesai dengan deadline <= H-3 (termasuk yang terlambat)
    'tugas_mendesak' => count_of($pdo,
        "SELECT COUNT(*) FROM tasks
         WHERE user_id = ? AND status = 'Belum Selesai' AND deadline <= DATE_ADD(CURDATE(), INTERVAL 3 DAY)", [$uid]),
    // total catatan kuliah yang tersimpan
    'total_catatan' => count_of($pdo,
        'SELECT COUNT(*) FROM lecture_notes n
         JOIN course_sessions s ON s.id = n.session_id
         JOIN courses c ON c.id = s.course_id WHERE c.user_id = ?', [$uid]),
]);
