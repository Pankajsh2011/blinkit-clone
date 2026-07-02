"""
Kafka consumer that listens to order/delivery lifecycle events and sends
notifications (SMS/push). Sending is mocked here (logs to stdout) — swap in
a real provider (MSG91, Twilio, FCM) by replacing `send_notification`.
"""
import os
import json
import logging
import time

logging.basicConfig(level=logging.INFO, format="%(asctime)s [notif] %(message)s")
logger = logging.getLogger("notification-service")

KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka:9092")
TOPICS = ["order.placed", "order.confirmed", "order.status_changed", "delivery.assigned", "delivery.completed", "inventory.low_stock"]

MESSAGES = {
    "order.placed": lambda e: f"Order {e.get('order_id')} received! We're getting it ready.",
    "order.confirmed": lambda e: f"Order {e.get('order_id')} confirmed. Packing now.",
    "order.status_changed": lambda e: f"Order {e.get('order_id')} is now {e.get('status')}.",
    "delivery.assigned": lambda e: f"Delivery partner assigned for order {e.get('order_id')}.",
    "delivery.completed": lambda e: f"Order {e.get('order_id')} delivered. Enjoy!",
    "inventory.low_stock": lambda e: f"[ADMIN ALERT] Low stock for product {e.get('product_id')} at store {e.get('dark_store_id')} (qty={e.get('quantity')}).",
}


def send_notification(topic: str, event: dict):
    text = MESSAGES.get(topic, lambda e: str(e))(event)
    logger.info(f"NOTIFY -> {text}")


def run():
    from kafka import KafkaConsumer
    for attempt in range(10):
        try:
            consumer = KafkaConsumer(
                *TOPICS,
                bootstrap_servers=KAFKA_BROKER,
                value_deserializer=lambda v: json.loads(v.decode("utf-8")),
                auto_offset_reset="latest",
                group_id="notification-service",
            )
            logger.info(f"Connected to Kafka, listening on {TOPICS}")
            for message in consumer:
                send_notification(message.topic, message.value)
            return
        except Exception as e:
            logger.warning(f"Kafka not ready ({e}), retrying in 5s... ({attempt+1}/10)")
            time.sleep(5)
    logger.error("Could not connect to Kafka after retries. Exiting.")


if __name__ == "__main__":
    run()
