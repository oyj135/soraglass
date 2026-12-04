<?php
/**
 * 碎语
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}
$this->need('header.php');

$GLOBALS['SG_NOTES_HEAD'] = [
    'title'       => (string) $this->title,
    'sub'         => sg_page_sub($this, '短句与随想 · 想到什么写什么'),
    'center'      => true,
];

$this->need('partials/notes-stream.php');
$this->need('footer.php');
