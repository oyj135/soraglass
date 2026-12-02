<?php
/**
 * 空璃小站数据总览独立页模板（支持后台直接选择）。
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';

$this->need('header.php');
$this->need('partials/views/overview.php');
$this->need('footer.php');
