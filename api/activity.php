<?php
require_once __DIR__ . '/../includes/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method tidak didukung'], 405);

$uid = user_id();
$period = $_GET['period'] ?? 'week';
if (!in_array($period, ['week', 'month', 'semester'], true)) {
    json_out(['error' => 'Periode tidak valid'], 422);
}

$today = new DateTimeImmutable('today', new DateTimeZone('Asia/Jakarta'));
if ($period === 'week') {
    $start = $today->modify('monday this week');
    $end = $start->modify('+6 days');
    $title = 'Minggu ini';
} elseif ($period === 'month') {
    $start = $today->modify('first day of this month');
    $end = $today->modify('last day of this month');
    $title = 'Bulan ini';
} else {
    $start = $today->modify('-111 days');
    $end = $today;
    $title = '16 minggu terakhir';
}

$duration = $start->diff($end)->days + 1;
$previousEnd = $start->modify('-1 day');
$previousStart = $previousEnd->modify('-' . ($duration - 1) . ' days');

$pdo = db();
$query = static function (
    DateTimeImmutable $from,
    DateTimeImmutable $to,
    string $activityType
) use ($pdo, $uid): array {
    $s = $pdo->prepare('SELECT DATE(occurred_at) AS activity_date, COUNT(*) AS total
                        FROM student_activities
                        WHERE user_id = ? AND activity_type = ?
                          AND occurred_at >= ? AND occurred_at < DATE_ADD(?, INTERVAL 1 DAY)
                        GROUP BY DATE(occurred_at) ORDER BY activity_date');
    $s->execute([
        $uid,
        $activityType,
        $from->format('Y-m-d') . ' 00:00:00',
        $to->format('Y-m-d') . ' 00:00:00',
    ]);
    return $s->fetchAll();
};

$metric = static function (string $activityType) use (
    $query,
    $start,
    $end,
    $previousStart,
    $previousEnd
): array {
    $series = $query($start, $end, $activityType);
    $previous = $query($previousStart, $previousEnd, $activityType);
    $total = array_sum(array_column($series, 'total'));
    $previousTotal = array_sum(array_column($previous, 'total'));
    $change = $previousTotal === 0
        ? ($total === 0 ? 0 : null)
        : round((($total - $previousTotal) / $previousTotal) * 100, 1);

    return [
        'total' => (int)$total,
        'previous_total' => (int)$previousTotal,
        'change_percent' => $change,
        'series' => array_map(static function (array $row): array {
            return [
                'date' => $row['activity_date'],
                'total' => (int)$row['total'],
            ];
        }, $series),
    ];
};

json_out([
    'period' => $period,
    'title' => $title,
    'start' => $start->format('Y-m-d'),
    'end' => $end->format('Y-m-d'),
    'attendance' => $metric('attendance_recorded'),
    'tasks' => $metric('task_completed'),
]);
