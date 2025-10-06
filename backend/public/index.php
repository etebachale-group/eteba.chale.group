<?php
// Simple REST front controller with basic routing and JSON responses
header('Content-Type: application/json');

define('BASE_PATH', dirname(__DIR__));
$config = require BASE_PATH . '/config.php';
require_once BASE_PATH . '/routes/api.php';
