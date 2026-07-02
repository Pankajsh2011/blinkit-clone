# Kafka Topics

| Topic                  | Producer            | Consumer(s)              | Payload                                   |
|-------------------------|----------------------|---------------------------|--------------------------------------------|
| order.placed            | order-service        | notification-service      | order_id, customer_id, dark_store_id       |
| order.confirmed         | order-service        | notification-service      | order_id                                   |
| order.status_changed    | order-service        | notification-service       | order_id, status                           |
| delivery.assigned       | delivery-service      | notification-service       | order_id, partner_id                       |
| delivery.completed      | delivery-service      | notification-service       | order_id                                   |
| inventory.low_stock     | inventory-service     | notification-service       | dark_store_id, product_id, quantity        |

Topics auto-create on first publish (Kafka `auto.create.topics.enable=true` by default).
