<?php
/**
 * 前端效果展厅
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/lib/effects-lab.php';
$sgEffectsLibrary = sg_effects_library($this);
$this->need('header.php');
require __DIR__ . '/partials/views/effects-lab.php';
$this->need('footer.php');
