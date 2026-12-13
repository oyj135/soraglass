<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;

define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __TYPECHO_ROOT_DIR__ . '/lib/config.php';

function verify(bool $valid, string $message): void
{
    if (!$valid) throw new RuntimeException($message);
    echo "PASS $message\n";
}

final class TimePage
{
    public string $title = '时光机';
    public object $options;

    public function need(string $template): void {}

    public function render(?string $history, string $models = ''): DOMXPath
    {
        $this->options = (object) ['sgTimeMilestones' => '1999-01-01|旧配置', 'sgTimeModels' => $models];
        $GLOBALS['SG_CONTEXT'] = $this;
        $directory = sys_get_temp_dir() . '/sg-time-' . bin2hex(random_bytes(10));
        mkdir($directory . '/data', 0700, true);
        try {
            copy(SG_ROOT . '/page-time.php', $directory . '/page-time.php');
            if ($history !== null) file_put_contents($directory . '/data/history.md', $history);
            ob_start();
            require $directory . '/page-time.php';
            $html = ob_get_clean();
        } finally {
            unset($GLOBALS['SG_CONTEXT']);
            if (is_file($directory . '/data/history.md')) unlink($directory . '/data/history.md');
            unlink($directory . '/page-time.php');
            rmdir($directory . '/data');
            rmdir($directory);
        }
        $document = new DOMDocument();
        $document->loadHTML('<meta charset="UTF-8">' . $html, LIBXML_NOERROR | LIBXML_NONET);
        return new DOMXPath($document);
    }
}

function historyText(string $text): string
{
    $text = preg_replace('/\*\*\((\d+)\)/', '$1', $text);
    $text = preg_replace_callback('/[①-⑳㉑-㉟㊱-㊿]/u', static function (array $match): string {
        $point = mb_ord($match[0], 'UTF-8');
        if ($point <= 0x2473) return (string) ($point - 0x2460 + 1);
        if ($point <= 0x325f) return (string) ($point - 0x3251 + 21);
        return (string) ($point - 0x32b1 + 36);
    }, $text);
    return preg_replace('/\s+|\*\*|`/u', '', $text);
}

$page = new TimePage();
$history = file_get_contents(dirname(SG_ROOT) . '/docs/HISTORY.md');
$result = $page->render($history);
$expected = [];
foreach (preg_split('/\R/u', $history) as $index => $line) {
    if (str_starts_with($line, '## ')) $date = trim(substr($line, 3));
    if (!str_starts_with($line, '- ')) continue;
    $entry = preg_replace('/^(\*\*.*?\*\*|.*?）)：/u', '$1', substr($line, 2));
    $expected[$date][$index + 1] = historyText($entry);
}
krsort($expected);
$mismatches = [];
foreach ($expected as $date => $entries) {
    $group = '//li[@class="sg-time-item"][.//span[@class="sg-time-when-year"]="' . substr($date, 0, 4) . '" and .//span[@class="sg-time-when-day"]="' . substr($date, 5) . '"]';
    $rounds = $result->query($group . '//div[@class="sg-time-round-body"]');
    $position = 0;
    foreach ($entries as $line => $text) {
        $round = $rounds->item($position++);
        if (!$round) {
            $mismatches[] = $line;
            continue;
        }
        foreach ($result->query('.//span[@class="sg-time-ms-tag" or (@class="sg-time-sub-num" and .="·")]', $round) as $decoration) {
            $decoration->parentNode->removeChild($decoration);
        }
        if (historyText($round->textContent) !== $text) $mismatches[] = $line;
    }
}
$count = array_sum(array_map('count', $expected));
verify($count > 0 && !$mismatches, "母本 $count 条记录，差异行数 " . count($mismatches) . ($mismatches ? '，首批行号 ' . implode(',', array_slice($mismatches, 0, 10)) : ''));
verify($result->query('//li[@class="sg-time-item"]')->length === count($expected)
    && $result->query('//li[@class="sg-time-round"]')->length === $count, '同日合并，时间线无额外记录');
verify(!$result->query('//*[@class="sg-time-sub-text" or @class="sg-time-round-text"][not(normalize-space())]')->length, '无空正文和空白子项');

$sample = <<<'HISTORY'
## 2026-12-08
- **最新**：长段落前言——① **重建**（保留括号），**推翻首轮㉝**。㊿ **结尾**；保留分号与 **③ 保留**，推翻首轮㉛。
## 2025-11-05
- **旧年**：`<b>` 与 **加粗**
### 2026-01-02
- **首条 <标记>**：**(1) 分项**：只有一个冒号
## 2026-01-02
- 无加粗标题（反馈）：前导 **正文**：详情
HISTORY;
$samplePage = $page->render($sample, 'Model|60%');
verify($samplePage->query('//li[@class="sg-time-ms"]')->length === 2
    && $samplePage->evaluate('string(//li[time="2026-01-02"]//h3)') === '首条 <标记>'
    && $samplePage->evaluate('string(//li[time="2025-11-05"]//h3)') === '旧年'
    && $samplePage->query('//span[@class="sg-time-ms-tag"]')->length === 2, '跨年只标每年首个记录日的首条，忽略旧设置');
verify($samplePage->query('//li[@class="sg-time-round"]')->length === 4
    && $samplePage->query('//span[@class="sg-time-sub-num" and .="50"]')->length === 1
    && $samplePage->evaluate('string(//p[@class="sg-time-round-title" and starts-with(.,"无加粗标题")])') === '无加粗标题（反馈）', '同日追加、圈号和普通标题');
verify($samplePage->query('//*[@data-sg-time-latest]//span[@class="sg-time-sub-num"]')->length === 3
    && $samplePage->query('//strong[.="推翻首轮㉝" or .="③ 保留"]')->length === 2
    && $samplePage->query('//div[@class="sg-time-sub-text" and contains(.,"推翻首轮㉛")]')->length === 1, '保留句中圈号引用和强调，不错拆成小节');
verify(trim($samplePage->evaluate('string(//div[@class="sg-time-sub-text"][strong="重建"])')) === '重建（保留括号），推翻首轮㉝。', '小节保留原标点');
verify($samplePage->evaluate('string(//code)') === '<b>'
    && $samplePage->evaluate('string(//span[@class="sg-time-model-ratio"])') === '60%', '行内代码转义，保留模型面板');
foreach ([null, '', "## 2026-01-01\n"] as $blank) {
    $empty = $page->render($blank);
    verify($empty->query('//*[@class="sg-time-empty"]')->length === 1
        && !$empty->query('//*[@class="sg-time-milestones" or @data-sg-model-chart or @data-sg-time-year]')->length, '缺文件或无记录时展示空态');
}
verify(!str_contains(file_get_contents(SG_ROOT . '/lib/admin.php'), 'sgTimeMilestones'), '后台已移除里程碑字段');
