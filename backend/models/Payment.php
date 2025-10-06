<?php
class Payment {
  public int $id; public int $order_id; public string $provider; public string $provider_payment_id; public float $amount; public string $currency; public string $status; public string $created_at;
}
