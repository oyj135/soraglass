<?php
/**
 * 「AI 助手」—— 站内问答面板（流式，2026-11-29 第一百二十三轮）。
 *
 * 设计取向（改动前先读）：
 *  1. **复用日报那套凭据**，不新增 Key：Key / 接口地址 / 模型全部来自 sg_ai_cfg()。
 *     日报只读缓存、不实时请求；助手是实时对话，所以共用一份额度时由本文件限流兜住。
 *  2. **额度是全局硬约束**。免费中转（chatanywhere 之类）一天只有 100 次调用，
 *     这里默认日上限 80（留 20 给日报），并且**先占位后请求**：并发再多也不会超发。
 *     每个 IP 再加 60 秒 3 次 / 1 小时 20 次两道窗口，防止一个人吃掉整天的额度。
 *  3. **正文不经前端上传**。前端只给问题、当前页 cid 与对话历史；
 *     资料由服务端用 sg_search_rows() 检索、按 cid 读库重建 ——
 *     否则这个端点就是一个公开的免费模型代理。
 *  4. **引用使用结构化来源**。站内链接由 sg_search_permalink() 生成；开启联网时，
 *     只读取上游返回的 url_citation，不把模型正文中的网址当作引用。
 *  5. **只有 openai 兼容格式走真流式**。anthropic / gemini 的 SSE 事件形状不同，
 *     为它们各写一套解析不划算：这两类服务商降级为「一次性拿到全文 → 包成 SSE」，
 *     前端代码路径完全一致。
 *
 * 端点：POST /?sg-assistant=chat （JSON body，SSE 响应）
 *       POST /?sg-assistant=reset （清空当日计数，仅管理员）
 *
 * 依赖：lib/ai.php（sg_ai_cfg / sg_ai_request / sg_ai_api_error）、
 *       lib/search.php（sg_search_rows / sg_search_permalink）、
 *       lib/config.php（sg_opt / sg_cache_file / sg_user_is_admin）。
 */

/**
 * 助手配置。key / endpoint / model 全部来自日报；联网开关仅影响助手。
 *
 * @return array{enabled:bool,key:string,endpoint:string,model:string,format:string,daily:int,maxTokens:int,webSearch:bool}
 */
function sg_assistant_cfg(): array
{
    $ai = sg_ai_cfg();
    return [
        /* 留空 Key 即关闭（与日报同一条判定）；sgAiChat 是独立开关，默认开。 */
        'enabled'   => sg_opt('sgAiChat', 'on') === 'on' && $ai['key'] !== '' && $ai['endpoint'] !== '',
        'key'       => (string) $ai['key'],
        'endpoint'  => (string) $ai['endpoint'],
        'model'     => (string) $ai['model'],
        'format'    => (string) $ai['format'],
        /* 免费额度一天 100 次，默认只给助手 80 —— 日报一旦当天没额度就整天没有内容。 */
        'daily'     => max(1, min(100, (int) sg_opt('sgAiChatDaily', '80'))),
        'maxTokens' => 1200,
        /* DeepSeek 官方联网工具是可选扩展；默认关闭，避免不兼容中转站收到未知参数。 */
        'webSearch' => sg_opt('sgAiChatWebSearch', 'off') === 'on' && $ai['format'] === 'openai',
    ];
}

/** 入口是否渲染：模板里调用，必须轻量。 */
function sg_assistant_enabled(): bool
{
    return sg_assistant_cfg()['enabled'];
}

/** 今日剩余次数（只读快照，面板首屏显示用）。 */
function sg_assistant_left(): int
{
    $cfg = sg_assistant_cfg();
    $ledger = sg_assistant_ledger_read();
    return max(0, $cfg['daily'] - (int) ($ledger['used'] ?? 0));
}

/** 计数账本文件：按站点区分，落在 sg_cache_file 的临时目录（不在 web 根）。 */
function sg_assistant_ledger_file(): string
{
    static $file = null;
    if ($file !== null) {
        return $file;
    }
    $site = '';
    $options = sg_options();
    if (is_object($options)) {
        $site = (string) ($options->siteUrl ?? '');
    }
    $file = sg_cache_file('soraglass-ai-chat-' . substr(md5($site . '|' . SG_ROOT), 0, 10) . '.json');
    return $file;
}

/**
 * 读账本（不加锁，仅用于展示）。跨天自动视为 0。
 *
 * @return array{day:string,used:int,ips:array<string,array<int,int>>}
 */
function sg_assistant_ledger_read(): array
{
    $file = sg_assistant_ledger_file();
    $raw = $file !== '' && is_file($file) ? @file_get_contents($file) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $today = date('Ymd');
    if (!is_array($data) || (string) ($data['day'] ?? '') !== $today) {
        return ['day' => $today, 'used' => 0, 'ips' => []];
    }
    return [
        'day'  => $today,
        'used' => max(0, (int) ($data['used'] ?? 0)),
        'ips'  => is_array($data['ips'] ?? null) ? $data['ips'] : [],
    ];
}

/**
 * 占位一次调用：检查日上限 + 每 IP 双窗口，通过则把计数写回。
 *
 * 用「同一文件 c+ + flock(LOCK_EX)」做读改写，不额外开锁文件：
 * 免费额度只有三位数，超发的代价是当天直接没得用，所以宁可严格。
 *
 * @return array{ok:bool,left:int,message:string}
 */
function sg_assistant_reserve(): array
{
    $cfg = sg_assistant_cfg();
    $file = sg_assistant_ledger_file();
    $fail = static fn(string $message): array => ['ok' => false, 'left' => 0, 'message' => $message];

    if ($file === '') {
        return $fail('服务端缓存目录不可写，AI 助手暂不可用。');
    }
    $handle = @fopen($file, 'c+');
    if (!$handle || !flock($handle, LOCK_EX)) {
        if ($handle) {
            fclose($handle);
        }
        return $fail('服务端缓存目录不可写，AI 助手暂不可用。');
    }

    $raw = stream_get_contents($handle);
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $today = date('Ymd');
    if (!is_array($data) || (string) ($data['day'] ?? '') !== $today) {
        $data = ['day' => $today, 'used' => 0, 'ips' => []];
    }
    if (!is_array($data['ips'] ?? null)) {
        $data['ips'] = [];
    }

    $now = time();
    /* 只保留 1 小时内的戳；顺手清掉空条目，账本不会越写越大 */
    foreach ($data['ips'] as $key => $stamps) {
        $keep = [];
        foreach ((array) $stamps as $stamp) {
            if ((int) $stamp > $now - 3600) {
                $keep[] = (int) $stamp;
            }
        }
        if ($keep) {
            $data['ips'][$key] = $keep;
        } else {
            unset($data['ips'][$key]);
        }
    }

    $ip = sg_sidebar_client_ip();
    $key = $ip !== '' ? substr(hash('sha256', $ip), 0, 16) : 'anon';
    $mine = (array) ($data['ips'][$key] ?? []);

    /* 管理员不受 IP 限流，但仍占用全局额度 —— 站长调试不该把访客的份刷没。 */
    $admin = sg_user_is_admin();
    if (!$admin) {
        $perMinute = 0;
        foreach ($mine as $stamp) {
            if ((int) $stamp > $now - 60) {
                $perMinute++;
            }
        }
        if ($perMinute >= 3) {
            flock($handle, LOCK_UN);
            fclose($handle);
            return $fail('问得有点快，等一分钟再试。');
        }
        if (count($mine) >= 20) {
            flock($handle, LOCK_UN);
            fclose($handle);
            return $fail('这一小时问得比较多了，歇一会儿再来。');
        }
        if ((int) $data['used'] >= $cfg['daily']) {
            flock($handle, LOCK_UN);
            fclose($handle);
            return $fail('今天的问答额度已经用完了，明天再来。');
        }
    }

    $data['used'] = (int) $data['used'] + 1;
    $mine[] = $now;
    $data['ips'][$key] = $mine;

    $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (is_string($body)) {
        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, $body);
        fflush($handle);
    }
    flock($handle, LOCK_UN);
    fclose($handle);

    return ['ok' => true, 'left' => max(0, $cfg['daily'] - $data['used']), 'message' => ''];
}

/**
 * 上游彻底没响应时把刚占的额度退回去。
 *
 * 只在「一条内容都没收到」时调用：收到过任何 delta 说明模型已经开工，
 * 退款会把免费额度算成无限。多退一次的代价是当天少问一句，宁可保守。
 */
function sg_assistant_release(): void
{
    $file = sg_assistant_ledger_file();
    if ($file === '' || !is_file($file)) {
        return;
    }
    $handle = @fopen($file, 'c+');
    if (!$handle || !flock($handle, LOCK_EX)) {
        if ($handle) {
            fclose($handle);
        }
        return;
    }
    $raw = stream_get_contents($handle);
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    if (is_array($data) && (string) ($data['day'] ?? '') === date('Ymd') && (int) ($data['used'] ?? 0) > 0) {
        $data['used'] = (int) $data['used'] - 1;
        $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (is_string($body)) {
            rewind($handle);
            ftruncate($handle, 0);
            fwrite($handle, $body);
            fflush($handle);
        }
    }
    flock($handle, LOCK_UN);
    fclose($handle);
}

/** 正文转纯文本：剥 Markdown 编辑器前缀、标签、压缩空白、按字数截断。 */
function sg_assistant_plain(string $text, int $limit): string
{
    /* Typecho Markdown 编辑器写入的内容带 15 字符前缀，直读不剥会让首字符判断全错 */
    $text = (string) preg_replace('/^<!--markdown-->/', '', $text);
    $text = (string) preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', ' ', $text);
    $text = (string) preg_replace('#<(br|/p|/div|/h[1-6]|/li|/blockquote)\b[^>]*>#i', "\n", $text);
    $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = (string) preg_replace('/[ \t\x{00A0}]+/u', ' ', $text);
    $text = (string) preg_replace('/\n{3,}/', "\n\n", $text);
    $text = trim($text);
    if ($limit > 0 && mb_strlen($text, 'UTF-8') > $limit) {
        $text = mb_substr($text, 0, $limit, 'UTF-8') . '…';
    }
    return $text;
}

/**
 * 兜底资料：检索一条都没命中时，给最近 5 篇文章的标题 + 摘要。
 *
 * 「这个站写了什么」「有哪些文章」是最常见的第一个问题，而这种整句几乎不可能
 * 命中 LIKE（中文没有空格可拆）。与其让模型答「资料里没写到」，不如直接把真实
 * 的最近文章列表给它 —— 内容仍然全部来自数据库，不是模型编的。
 *
 * @return array<int,array{title:string,url:string,text:string}>
 */
function sg_assistant_overview(int $limit = 5): array
{
    $skip = array_values(array_filter(array_map('intval', array_merge(sg_note_cids(), sg_chatter_tag_cids()))));
    try {
        $db = \Typecho\Db::get();
        $query = $db->select('cid', 'title', 'slug', 'type', 'created', 'text')
            ->from('table.contents')
            ->where('status = ?', 'publish')
            ->where("type IN ('post', 'page')")
            ->where('(password IS NULL OR password = \'\')')
            ->where('created < ?', (int) (sg_options()->time ?? time()));
        if ($skip) {
            $query->where('cid NOT IN (' . implode(',', $skip) . ')');
        }
        $rows = $db->fetchAll($query->order('created', \Typecho\Db::SORT_DESC)->limit($limit));
    } catch (\Throwable $e) {
        return [];
    }

    $items = [];
    foreach ($rows as $row) {
        $text = sg_assistant_plain((string) ($row['text'] ?? ''), 320);
        $title = trim((string) ($row['title'] ?? ''));
        if ($title === '') {
            /* 无标题的正文条目用首句当标题，否则列表里一排「（无标题）」既难读也占引用位 */
            $title = $text !== '' ? mb_substr($text, 0, 20, 'UTF-8') . '…' : '（无标题）';
        }
        $items[] = [
            'title' => $title,
            'url'   => sg_search_permalink($row),
            'text'  => $text !== '' ? $text : '（这篇没有正文）',
        ];
    }
    return $items;
}

/**
 * 组装资料：当前页正文优先，其次是站内检索命中的 3 篇。
 *
 * 总预算 6000 字（约 4500 token）。单篇 1500 字，剩余预算不足时按剩余量截断，
 * 避免「三篇都很长」把上下文撑爆、反而挤掉对话历史。
 *
 * @return array{materials:array<int,array{title:string,url:string,text:string}>,block:string}
 */
function sg_assistant_materials(string $question, int $cid): array
{
    $items = [];
    $seen = [];

    if ($cid > 0) {
        try {
            /* Typecho\Db\Query 只有链式构造方法，取行必须回到 Db 实例上调用；
               直接 ->row() / ->fetchAll() 会抛「undefined method」并被下面的 catch 吞掉。 */
            $db = \Typecho\Db::get();
            $row = $db->fetchRow(
                $db->select('cid', 'title', 'slug', 'type', 'created', 'text')
                    ->from('table.contents')
                    ->where('cid = ?', $cid)
                    ->where('status = ?', 'publish')
                    ->limit(1)
            );
        } catch (\Throwable $e) {
            $row = null;
        }
        if (is_array($row) && !empty($row['cid'])) {
            $text = sg_assistant_plain((string) ($row['text'] ?? ''), 1500);
            if ($text !== '') {
                $items[] = [
                    'title' => trim((string) ($row['title'] ?? '')) ?: '当前页面',
                    'url'   => sg_search_permalink($row),
                    'text'  => $text,
                ];
                $seen[(int) $row['cid']] = true;
            }
        }
    }

    foreach (sg_search_rows($question, 6) as $row) {
        if (count($items) >= 4) {
            break;
        }
        $id = (int) ($row['cid'] ?? 0);
        if ($id <= 0 || isset($seen[$id])) {
            continue;
        }
        $text = sg_assistant_plain((string) ($row['text'] ?? ''), 1200);
        if ($text === '') {
            continue;
        }
        $seen[$id] = true;
        $items[] = [
            'title' => trim((string) ($row['title'] ?? '')) ?: '未命名',
            'url'   => sg_search_permalink($row),
            'text'  => $text,
        ];
    }

    $overview = false;
    if (!$items) {
        $items = sg_assistant_overview(5);
        $overview = (bool) $items;
    }

    /* 总预算收口：从后往前砍，当前页（第一条）始终保留 */
    $budget = 6000;
    $kept = [];
    foreach ($items as $item) {
        $length = mb_strlen($item['text'], 'UTF-8');
        if ($budget <= 0) {
            break;
        }
        if ($length > $budget) {
            $item['text'] = mb_substr($item['text'], 0, $budget, 'UTF-8') . '…';
            $length = $budget;
        }
        $kept[] = $item;
        $budget -= $length;
    }

    $lines = [];
    if ($overview) {
        $lines[] = '（以下是本站最新的文章与页面列表，可用于回答「站里有什么」这类问题）';
    }
    foreach ($kept as $index => $item) {
        $lines[] = '### 资料 ' . ($index + 1) . '：' . $item['title'] . "\n" . $item['text'];
    }
    return ['materials' => $kept, 'block' => implode("\n\n", $lines)];
}

/** 系统提示词：只许基于资料、不产出链接、控制长度。 */
function sg_assistant_system(bool $webSearch = false): string
{
    $rules = [
        '你是「空璃」个人站点的 AI 助手，回答访客关于这个站点内容的问题。',
        '规则：',
        $webSearch
            ? '1. 优先依据下方本站资料；资料不足时可使用联网搜索补充，并清楚区分站内信息与网络信息。'
            : '1. 只依据下方提供的「资料」回答；资料里没有的，直接说「站内资料里没写到」，不要用常识补全，也不要猜。',
        $webSearch
            ? '2. 不要在正文中手写网址；联网来源会由界面自动附上引用。'
            : '2. 不要输出任何网址，也不要写「点击这里」「详见链接」；需要指路时只说文章标题。',
        '3. 用中文回答，控制在 6 句以内；需要分点时最多 5 条，用「- 」开头。',
        '4. 不评价站长本人，不编造日期、数字、版本号、价格。',
        '5. 与站点内容无关的问题（写代码、闲聊、时政），用一句话礼貌说明这里只答站内内容。',
    ];
    return implode("\n", $rules);
}

/** 把前端传来的历史裁剪成安全的 messages 片段。 */
function sg_assistant_history($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    foreach (array_slice($raw, -8) as $item) {
        if (!is_array($item)) {
            continue;
        }
        $role = (string) ($item['role'] ?? '');
        $content = trim((string) ($item['content'] ?? ''));
        if (!in_array($role, ['user', 'assistant'], true) || $content === '') {
            continue;
        }
        $out[] = ['role' => $role, 'content' => mb_substr($content, 0, 500, 'UTF-8')];
    }
    return $out;
}

/* ------------------------------------------------------------------ */
/* SSE 输出                                                            */
/* ------------------------------------------------------------------ */

/** 清掉所有缓冲。Typecho / FPM 默认有 output_buffering，不清就会攒到结束才发。 */
function sg_assistant_flush_buffers(): void
{
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    @ini_set('zlib.output_compression', '0');
}

/** 写一条 SSE 事件。data 一律 JSON，回答里的换行/引号不会破坏分帧。 */
function sg_assistant_sse(string $event, array $data): void
{
    echo 'event: ' . $event . "\n";
    echo 'data: ' . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n";
    @flush();
}

/** 过滤模型给出的引用，只允许绝对 HTTP(S) 链接并按 URL 去重。 */
function sg_assistant_citation_refs(array $annotations): array
{
    $refs = [];
    foreach ($annotations as $annotation) {
        if (!is_array($annotation)) {
            continue;
        }
        $citation = ($annotation['type'] ?? '') === 'url_citation' ? ($annotation['url_citation'] ?? null) : null;
        if (!is_array($citation) || !is_string($citation['url'] ?? null)) {
            continue;
        }
        $url = trim($citation['url']);
        $parts = parse_url($url);
        if (!is_array($parts) || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
            || isset($parts['user']) || isset($parts['pass']) || filter_var($url, FILTER_VALIDATE_URL) === false) {
            continue;
        }
        $title = is_string($citation['title'] ?? null) ? trim($citation['title']) : '';
        $refs[$url] = ['title' => mb_substr($title !== '' ? $title : $url, 0, 180, 'UTF-8'), 'url' => $url, 'source' => 'web'];
        if (count($refs) >= 8) {
            break;
        }
    }
    return array_values($refs);
}

/**
 * 真流式：向 OpenAI 兼容接口发 stream=true，逐块解析 delta 回调出去。
 *
 * 返回 [是否收到过内容, 错误文案]。HTTP 非 2xx 时把 body 攒起来，
 * 结束后用 sg_ai_api_error() 翻译成站长能照着改的话。
 *
 * @param callable(string):void $onDelta
 * @return array{0:bool,1:string}
 */
function sg_assistant_stream(array $cfg, array $messages, callable $onDelta, ?callable $onCitations = null): array
{
    $payload = [
        'model'       => $cfg['model'],
        'stream'      => true,
        'temperature' => 0.3,
        'max_tokens'  => (int) $cfg['maxTokens'],
        'messages'    => $messages,
    ];
    if (!empty($cfg['webSearch'])) {
        /* DeepSeek 扩展格式；模型判断是否需要搜索，不强制 tool_choice。 */
        $payload['tools'] = [['type' => 'deepseek_web_search']];
    }
    $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($body)) {
        return [false, '请求体构造失败。'];
    }
    if (!function_exists('curl_init')) {
        return [false, '服务器未启用 cURL，无法使用流式回答。'];
    }

    $buffer = '';
    $status = 0;
    $errorBody = '';
    $received = false;
    $upstreamError = '';
    $consume = static function (string $data) use (&$received, &$upstreamError, $onDelta, $onCitations, $cfg): void {
        $json = json_decode($data, true);
        if (!is_array($json)) {
            return;
        }
        if (isset($json['error'])) {
            $message = is_array($json['error']) ? ($json['error']['message'] ?? null) : $json['error'];
            $upstreamError = is_string($message) && $message !== '' ? $message : '未知错误';
            return;
        }
        $choice = $json['choices'][0] ?? [];
        $content = $choice['delta']['content'] ?? $choice['message']['content'] ?? null;
        $annotations = $choice['delta']['annotations'] ?? $choice['message']['annotations'] ?? null;
        if (!empty($cfg['webSearch']) && $onCitations !== null && is_array($annotations)) {
            $onCitations($annotations);
        }
        if (is_string($content) && $content !== '') {
            $received = true;
            $onDelta($content);
        }
    };

    $handle = curl_init($cfg['endpoint']);
    curl_setopt_array($handle, sg_http_curl_options() + [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $body,
        CURLOPT_RETURNTRANSFER => false,
        CURLOPT_TIMEOUT        => 90,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'Accept: text/event-stream',
            'Authorization: Bearer ' . $cfg['key'],
            /* 中转站（chatanywhere 等）按 UA 做风控时会直接 403，给一个正常标识 */
            'User-Agent: soraglass/1.0 (+https://github.com/oyj135/soraglass)',
            'Cache-Control: no-cache',
        ],
        CURLOPT_WRITEFUNCTION  => static function ($ch, string $chunk) use (&$buffer, &$status, &$errorBody, $consume): int {
            $length = strlen($chunk);
            if ($status === 0) {
                $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            }
            if ($status >= 400) {
                $errorBody .= $chunk;
                return $length;
            }

            $buffer .= $chunk;
            if (stripos((string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE), 'application/json') === 0) {
                return $length;
            }
            while (($pos = strpos($buffer, "\n")) !== false) {
                $line = rtrim(substr($buffer, 0, $pos), "\r");
                $buffer = substr($buffer, $pos + 1);
                if ($line === '' || strncmp($line, 'data:', 5) !== 0) {
                    continue;
                }
                $data = trim(substr($line, 5));
                if ($data === '' || $data === '[DONE]') {
                    continue;
                }
                $consume($data);
            }
            return $length;
        },
    ]);
    curl_exec($handle);
    $curlError = curl_error($handle);
    curl_close($handle);
    if ($status >= 200 && $status < 300 && $curlError === '' && trim($buffer) !== '') {
        $tail = trim($buffer);
        $consume(strncmp($tail, 'data:', 5) === 0 ? trim(substr($tail, 5)) : $tail);
    }

    if ($status >= 400) {
        $json = json_decode($errorBody, true);
        $message = is_array($json) && isset($json['error'])
            ? (is_array($json['error']) ? (string) ($json['error']['message'] ?? '') : (string) $json['error'])
            : '';
        return [false, $message !== '' ? sg_ai_api_error($message) : '模型接口返回 HTTP ' . $status . '。'];
    }
    if ($upstreamError !== '') {
        return [$received, sg_ai_api_error($upstreamError)];
    }
    if (!$received) {
        return [false, $curlError !== '' ? '模型接口连接失败：' . $curlError : '模型没有返回内容，请稍后再试。'];
    }
    return [true, ''];
}

/**
 * 非流式降级：anthropic / gemini 走 sg_ai_request 一次性拿全文，再包成一条 delta。
 * 前端拿到的仍是 SSE，不需要第二套解析。
 *
 * @param callable(string):void $onDelta
 * @return array{0:bool,1:string}
 */
function sg_assistant_once(array $cfg, array $messages, callable $onDelta): array
{
    $system = '';
    $user = '';
    foreach ($messages as $message) {
        if ($message['role'] === 'system') {
            $system .= $message['content'] . "\n";
        } else {
            $label = $message['role'] === 'assistant' ? '助手' : '访客';
            $user .= $label . '：' . $message['content'] . "\n";
        }
    }
    $text = sg_ai_request(trim($system), trim($user), ['maxTokens' => (int) $cfg['maxTokens']] + $cfg);
    if ($text === '') {
        return [false, sg_ai_error() ?: '模型没有返回内容，请稍后再试。'];
    }
    $onDelta($text);
    return [true, ''];
}

/* ------------------------------------------------------------------ */
/* 端点                                                                */
/* ------------------------------------------------------------------ */

/**
 * 清空当日计数（仅管理员，用于「额度被自己调试用完了」的兜底）。
 * 直接删账本文件，下次请求自然从 0 开始。
 */
function sg_assistant_reset(): void
{
    $file = sg_assistant_ledger_file();
    if ($file !== '' && is_file($file)) {
        @unlink($file);
    }
}

/**
 * 拒绝响应：丢掉 Typecho 的输出缓冲，然后自己发原始状态行。
 *
 * 两个坑都实测过，所以写得这么绕：
 * 1. Typecho 在 `Common::init()` 里用 `ob_start(callback)` 注册了「缓冲落地时调
 *    `Response::sendHeaders()`」的回调，它会用 Response 自己的 status（默认 200）
 *    重发状态行盖掉我们设的码 —— 必须先 `sg_assistant_flush_buffers()` 拆掉这层。
 * 2. 拆掉之后 `http_response_code($code)` 仍然不生效（实测响应行还是 200，虽然
 *    `http_response_code()` 回读是 $code），必须直接发 `HTTP/1.1` 原始状态行。
 * 3. 顺便绕开第三个坑：Typecho 的私有常量 `HTTP_CODE` 里没有 429，调
 *    `Response::setStatus(429)` 会在 sendHeaders 时抛 Undefined array key 警告。
 *
 * 只用于拒绝分支；正常 SSE 分支在 flush 之后自己发头。
 */
function sg_assistant_status(int $code): void
{
    sg_assistant_flush_buffers();

    $reasons = [
        400 => 'Bad Request',
        403 => 'Forbidden',
        405 => 'Method Not Allowed',
        415 => 'Unsupported Media Type',
        429 => 'Too Many Requests',
        503 => 'Service Unavailable',
    ];
    header('HTTP/1.1 ' . $code . ' ' . ($reasons[$code] ?? 'Error'), true, $code);
    header('Content-Type: application/json; charset=utf-8');
}

/**
 * 端点分发：POST /?sg-assistant=chat
 *
 * 必须放在 themeInit 里（与 sg_search_dispatch 同级），此时还没输出任何 HTML，
 * 可以先 session_write_close() 再吐 SSE —— 否则长连接会把同浏览器的其它请求
 * 排队到回答结束，表现为「整站卡住」。
 */
function sg_assistant_dispatch(): void
{
    if (!isset($_GET['sg-assistant']) || !is_string($_GET['sg-assistant'])) {
        return;
    }
    $action = (string) $_GET['sg-assistant'];
    $method = (string) ($_SERVER['REQUEST_METHOD'] ?? 'GET');

    if ($action === 'reset') {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: private, no-store');
        if ($method !== 'POST') {
            sg_assistant_status(405);
            header('Allow: POST');
            echo '{"ok":false,"error":"method-not-allowed"}';
            exit;
        }
        if (!sg_user_is_admin()) {
            sg_assistant_status(403);
            echo '{"ok":false,"error":"forbidden"}';
            exit;
        }
        sg_assistant_reset();
        echo '{"ok":true,"left":' . sg_assistant_cfg()['daily'] . '}';
        exit;
    }

    if ($action !== 'chat') {
        return;
    }

    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');

    if ($method !== 'POST') {
        sg_assistant_status(405);
        header('Allow: POST');
        echo json_encode(['ok' => false, 'message' => '只接受 POST。'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    /* 只收 JSON：跨站表单发不出 application/json（浏览器会先预检，预检被上面的 405 挡掉），
       等于顺手拿掉了「别的站点静默消耗额度」这条路。 */
    $contentType = strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? ''));
    if (strpos($contentType, 'application/json') === false) {
        sg_assistant_status(415);
        echo json_encode(['ok' => false, 'message' => '请求需为 application/json。'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $origin = strtolower((string) parse_url((string) ($_SERVER['HTTP_ORIGIN'] ?? ''), PHP_URL_HOST));
    $options = sg_options();
    $siteHost = is_object($options) ? strtolower((string) parse_url((string) ($options->siteUrl ?? ''), PHP_URL_HOST)) : '';
    if ($origin !== '' && $siteHost !== '' && $origin !== $siteHost) {
        sg_assistant_status(403);
        echo json_encode(['ok' => false, 'message' => '来源站点不被允许。'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $cfg = sg_assistant_cfg();
    if (!$cfg['enabled']) {
        sg_assistant_status(503);
        echo json_encode(['ok' => false, 'message' => 'AI 助手未开启或未配置 Key。'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $raw = (string) file_get_contents('php://input');
    $input = json_decode($raw, true);
    if (!is_array($input)) {
        sg_assistant_status(400);
        echo json_encode(['ok' => false, 'message' => '请求格式不正确。'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $question = trim((string) ($input['q'] ?? ''));
    $question = (string) preg_replace('/\s+/u', ' ', $question);
    if ($question === '' || mb_strlen($question, 'UTF-8') > 500) {
        sg_assistant_status(400);
        echo json_encode(['ok' => false, 'message' => '问题为空或过长（上限 500 字）。'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $cid = max(0, (int) ($input['cid'] ?? 0));
    $history = sg_assistant_history($input['hist'] ?? []);

    $reserve = sg_assistant_reserve();
    if (empty($reserve['ok'])) {
        sg_assistant_status(429);
        echo json_encode(['ok' => false, 'message' => (string) $reserve['message']], JSON_UNESCAPED_UNICODE);
        exit;
    }

    /* —— 从这里开始是长连接：释放会话锁，关掉 PHP 自己的超时 —— */
    @ignore_user_abort(false);
    @session_write_close();
    @set_time_limit(120);
    sg_assistant_flush_buffers();

    header('Content-Type: text/event-stream; charset=utf-8');
    header('Cache-Control: no-cache, no-store, must-revalidate');
    header('Connection: keep-alive');
    /* nginx 默认 fastcgi_buffering on 会把整段回答攒完再发，这一行让 nginx 放行 */
    header('X-Accel-Buffering: no');

    sg_assistant_sse('meta', ['left' => (int) $reserve['left']]);

    $context = sg_assistant_materials($question, $cid);
    $messages = [['role' => 'system', 'content' => sg_assistant_system($cfg['webSearch'])]];
    if ($context['block'] !== '') {
        $messages[] = ['role' => 'system', 'content' => "以下是本站资料：\n\n" . $context['block']];
    }
    foreach ($history as $item) {
        $messages[] = $item;
    }
    $messages[] = ['role' => 'user', 'content' => $question];

    $received = false;
    $error = '';
    $webRefs = [];
    $onCitations = static function (array $annotations) use (&$webRefs): void {
        foreach (sg_assistant_citation_refs($annotations) as $ref) {
            $webRefs[$ref['url']] = $ref;
        }
        $webRefs = array_slice($webRefs, 0, 8, true);
    };
    $onDelta = static function (string $delta) use (&$received): void {
        $received = true;
        sg_assistant_sse('delta', ['t' => $delta]);
    };

    if ($cfg['format'] === 'openai') {
        [$received, $error] = sg_assistant_stream($cfg, $messages, $onDelta, $onCitations);
    } elseif ($cfg['format'] === 'anthropic') {
        /* Claude 的非流式请求本身没问题，只是不逐字吐；包成一条 delta 后前端无感 */
        [$received, $error] = sg_assistant_once($cfg, $messages, $onDelta);
    } else {
        /* Gemini 的日报请求带 responseMimeType=json，复用会把回答变成 JSON；
           与其给一份错内容，不如明确告诉站长换 OpenAI 兼容服务商。 */
        $error = 'AI 助手只支持 OpenAI 兼容接口。请在后台把「AI 日报 · 服务商」改成「OpenAI（兼容通用）」，'
            . '接口地址填实际中转地址（如 chatanywhere），模型填该接口支持的模型名。';
    }

    if (!$received) {
        /* 一个 token 都没拿到：额度退回去，否则一次接口故障就白扣一天的量 */
        sg_assistant_release();
        sg_assistant_sse('error', ['message' => $error !== '' ? $error : '模型没有返回内容。']);
        exit;
    }

    /* 引用按标题去重：同题不同 cid（修订稿、草稿转正）在面板上并排毫无意义 */
    $refs = [];
    $seenTitle = [];
    foreach ($context['materials'] as $item) {
        $title = (string) $item['title'];
        if (isset($seenTitle[$title])) {
            continue;
        }
        $seenTitle[$title] = true;
        $refs[] = ['title' => $title, 'url' => $item['url']];
    }
    sg_assistant_sse('done', [
        'left'    => sg_assistant_left(),
        'refs'    => array_slice(array_merge($refs, array_values($webRefs)), 0, 20),
        'partial' => $error !== '',
    ]);
    exit;
}
