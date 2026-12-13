<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function sg_archives_index($archive, $requestedYear): array
{
    $db = \Typecho\Db::get();
    $notes = array_fill_keys(sg_note_cids(), true);
    $posts = $db->select('cid', 'created')->from('table.contents')
        ->where('type = ?', 'post')
        ->where('status = ?', 'publish')
        ->where('created < ?', (int) (sg_options()->time ?? time()))
        ->order('created', \Typecho\Db::SORT_DESC)
        ->order('cid', \Typecho\Db::SORT_DESC);

    $years = [];
    $rows = $db->query($posts);
    while ($row = $db->fetchRow($rows)) {
        if (isset($notes[$row['cid']])) continue;
        $created = (int) $row['created'];
        $year = (int) (new \Typecho\Date($created))->year;
        $years[$year] ??= ['count' => 0, 'latest' => $created];
        $years[$year]['earliest'] = $created;
        $years[$year]['count']++;
    }

    $selected = is_string($requestedYear) && isset($years[$requestedYear])
        ? (int) $requestedYear : array_key_first($years);
    $months = [];
    if ($selected === null) return compact('years', 'selected', 'months');

    $details = (clone $posts)->select(
        'cid', 'title', 'slug', 'created', 'modified', 'type', 'status', 'commentsNum',
        'allowComment', 'allowPing', 'allowFeed', 'template', 'password', 'authorId', 'parent'
    )->where('created >= ?', $years[$selected]['earliest'])
        ->where('created <= ?', $years[$selected]['latest']);
    $rows = $db->query($details);
    while ($row = $db->fetchRow($rows)) {
        if (isset($notes[$row['cid']])) continue;
        $post = clone $archive;
        $post->push($row);
        $month = $post->date->month;
        $title = trim(htmlspecialchars_decode((string) $post->title, ENT_QUOTES));
        $months[$month] ??= ['count' => 0, 'days' => []];
        $months[$month]['count']++;
        $months[$month]['days'][$post->date->day][] = [
            'title' => $title === '' ? '未命名文章' : $title,
            'url' => (string) $post->permalink,
        ];
    }
    return compact('years', 'selected', 'months');
}

function sg_archives_day(array $posts): array
{
    $groups = [];
    foreach ($posts as $index => $post) {
        if (preg_match('/^(.+?)\s*·\s*([0-9]{1,3})\s+(.+)$/u', $post['title'], $parts)) {
            $post['number'] = $parts[2];
            $post['chapter'] = $parts[3];
            $groups['series:' . $parts[1]][] = $post;
        } else {
            $groups[$index] = [$post];
        }
    }

    $entries = [];
    foreach ($groups as $key => $items) {
        $series = null;
        if (count($items) > 1) {
            $series = substr($key, strlen('series:'));
            usort($items, static fn($left, $right) => (int) $left['number'] <=> (int) $right['number']);
        }
        $entries[] = ['series' => $series, 'posts' => $items];
    }
    return $entries;
}
