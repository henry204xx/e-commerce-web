<?php
class Controller {
    protected function json($data, $statusCode = 200) {
        Response::json($data, $statusCode);
    }
}
?>