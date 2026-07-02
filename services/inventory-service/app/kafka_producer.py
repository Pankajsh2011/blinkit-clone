import os
import json
import logging

logger = logging.getLogger("inventory-kafka")
KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka:9092")

_producer = None


def get_producer():
    global _producer
    if _producer is None:
        try:
            from kafka import KafkaProducer
            _producer = KafkaProducer(
                bootstrap_servers=KAFKA_BROKER,
                value_serializer=lambda v: json.dumps(v).encode("utf-8"),
            )
        except Exception as e:
            logger.warning(f"Kafka unavailable, events will be dropped: {e}")
            _producer = False
    return _producer


def publish(topic: str, event: dict):
    producer = get_producer()
    if producer:
        try:
            producer.send(topic, event)
            producer.flush()
        except Exception as e:
            logger.warning(f"Failed to publish to {topic}: {e}")
    else:
        logger.info(f"[no-kafka] {topic}: {event}")
