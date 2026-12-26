<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function sg_effects_parse(string $raw): array
{
    $sgEffectBlocks = [];
    $sgInvalidEffectBlocks = 0;
    $sgEffectBody = str_replace(["\r\n", "\r"], "\n", sg_page_text_cleanup($raw));
    $sgCurrentEffect = null;
    $sgAllowedEffectTags = ['css', 'interaction', 'pointer'];
    $sgFinishEffectBlock = static function (array $block) use (&$sgEffectBlocks, &$sgInvalidEffectBlocks, $sgAllowedEffectTags): void {
        $tags = preg_split('/[\s,]+/', strtolower(trim($block['metadata']['tags'] ?? '')), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $tags = array_values(array_unique(array_intersect($tags, $sgAllowedEffectTags)));
        $source = trim(implode("\n", $block['source']));
    
        if (
            $block['malformed']
            || trim($block['metadata']['title'] ?? '') === ''
            || trim($block['metadata']['description'] ?? '') === ''
            || $tags === []
            || $source === ''
        ) {
            $sgInvalidEffectBlocks++;
            return;
        }
    
        $sgEffectBlocks[] = [
            'title' => trim($block['metadata']['title']),
            'description' => trim($block['metadata']['description']),
            'tags' => $tags,
            'source' => $source,
        ];
    };
    
    foreach (explode("\n", $sgEffectBody) as $sgEffectLine) {
        $sgTrimmedEffectLine = trim($sgEffectLine);
    
        if ($sgCurrentEffect === null) {
            if ($sgTrimmedEffectLine === ':::effect') {
                $sgCurrentEffect = ['metadata' => [], 'source' => [], 'in_source' => false, 'source_closed' => false, 'malformed' => false];
            }
            continue;
        }
    
        if ($sgCurrentEffect['in_source']) {
            if ($sgTrimmedEffectLine === '~~~~') {
                $sgCurrentEffect['in_source'] = false;
                $sgCurrentEffect['source_closed'] = true;
            } else {
                $sgCurrentEffect['source'][] = $sgEffectLine;
            }
            continue;
        }
    
        if ($sgCurrentEffect['source_closed']) {
            if ($sgTrimmedEffectLine === ':::') {
                $sgFinishEffectBlock($sgCurrentEffect);
                $sgCurrentEffect = null;
            } elseif ($sgTrimmedEffectLine !== '') {
                $sgCurrentEffect['malformed'] = true;
            }
            continue;
        }
    
        if ($sgTrimmedEffectLine === ':::') {
            $sgInvalidEffectBlocks++;
            $sgCurrentEffect = null;
            continue;
        }
    
        if ($sgTrimmedEffectLine === ':::effect') {
            $sgInvalidEffectBlocks++;
            $sgCurrentEffect = ['metadata' => [], 'source' => [], 'in_source' => false, 'source_closed' => false, 'malformed' => false];
            continue;
        }
    
        if ($sgTrimmedEffectLine === '~~~~html') {
            $sgCurrentEffect['in_source'] = true;
            continue;
        }
    
        if (preg_match('/^(title|description|tags)[ \t]*=(.*)$/', $sgTrimmedEffectLine, $sgEffectMetadata)) {
            $sgMetadataName = $sgEffectMetadata[1];
            if (array_key_exists($sgMetadataName, $sgCurrentEffect['metadata'])) {
                $sgCurrentEffect['malformed'] = true;
            } else {
                $sgCurrentEffect['metadata'][$sgMetadataName] = trim($sgEffectMetadata[2]);
            }
        } elseif ($sgTrimmedEffectLine !== '') {
            $sgCurrentEffect['malformed'] = true;
        }
    }
    
    if ($sgCurrentEffect !== null) {
        $sgInvalidEffectBlocks++;
    }
    return ['blocks' => $sgEffectBlocks, 'invalid' => $sgInvalidEffectBlocks];
}

/** Public pages only. Reading raw source must honor publication and password rules. */
function sg_effects_library(object $page, bool $isCategory = false): array
{
    $library = ['blocks' => [], 'categories' => [], 'invalid' => 0, 'error' => false, 'is_category' => $isCategory];
    try {
        $db = \Typecho\Db::get();
        $publicPages = $db->select()->from('table.contents')
            ->where('type = ?', 'page')->where('status = ?', 'publish')
            ->where('created < ?', (int) sg_options()->time)
            ->where("(password IS NULL OR password = '')");
        $current = $db->fetchRow((clone $publicPages)->where('cid = ?', (int) $page->cid));
        if (!$current) return $library;
        $exhibitionTemplates = ['page-effects.php', 'page-effects'];
        $categoryTemplates = ['page-effects-category.php', 'page-effects-category'];
        $exhibitions = $db->fetchAll((clone $publicPages)->where('template IN ?', $exhibitionTemplates));
        $findTopLevelCategoryExhibition = static function (array $category) use ($exhibitions): ?array {
            $match = null;
            $longestSlug = 0;
            $categorySlug = (string) $category['slug'];
            foreach ($exhibitions as $exhibition) {
                $exhibitionSlug = trim((string) $exhibition['slug']);
                if (
                    $exhibitionSlug !== ''
                    && strlen($exhibitionSlug) > $longestSlug
                    && str_starts_with($categorySlug, $exhibitionSlug . '-')
                ) {
                    $match = $exhibition;
                    $longestSlug = strlen($exhibitionSlug);
                }
            }
            return $match;
        };

        if ($isCategory) {
            $parentId = (int) $current['parent'];
            $parent = $parentId > 0
                ? $db->fetchRow((clone $publicPages)->where('cid = ?', $parentId)->where('template IN ?', $exhibitionTemplates))
                : $findTopLevelCategoryExhibition($current);
            if (!$parent) {
                $library['error'] = true;
                return $library;
            }
            $rows = [$current];
        } else {
            $categoryPages = $db->fetchAll((clone $publicPages)->where('template IN ?', $categoryTemplates)
                ->order('order', \Typecho\Db::SORT_ASC)->order('cid', \Typecho\Db::SORT_ASC));
            $rows = array_values(array_filter($categoryPages, static function (array $category) use ($current, $findTopLevelCategoryExhibition): bool {
                if ((int) $category['parent'] === (int) $current['cid']) return true;
                if ((int) $category['parent'] !== 0) return false;
                $exhibition = $findTopLevelCategoryExhibition($category);
                return $exhibition !== null && (int) $exhibition['cid'] === (int) $current['cid'];
            }));
            // Existing exhibitions can keep using their current body while migrating.
            $rows = array_merge([$current], $rows);
        }

        foreach ($rows as $row) {
            $parsed = sg_effects_parse((string) $row['text']);
            $library['invalid'] += $parsed['invalid'];
            $isRootBody = !$isCategory && (int) $row['cid'] === (int) $current['cid'];
            if ($isRootBody && $parsed['blocks'] === []) continue;
            $category = [
                'id' => (string) $row['cid'],
                'title' => $isRootBody ? '本页效果' : trim((string) $row['title']),
                'count' => count($parsed['blocks']),
            ];
            if ($category['title'] === '') $category['title'] = '未命名分类';
            $library['categories'][] = $category;
            foreach ($parsed['blocks'] as $block) {
                $block['category'] = $category['id'];
                $block['category_title'] = $category['title'];
                $library['blocks'][] = $block;
            }
        }
    } catch (\Throwable $error) {
        $library['error'] = true;
    }
    return $library;
}
