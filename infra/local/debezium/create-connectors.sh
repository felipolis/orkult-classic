#!/bin/sh
# Tells Debezium which databases have an outbox. Safe to run again: it updates what exists.
# The tables must already be there, so it runs after the migrations.
set -eu

connectors=http://localhost:8083/connectors

is_running() {
  # Once for the connector and once for its only task.
  test "$(curl --silent "$connectors/$1/status" | grep --only-matching '"state":"RUNNING"' | wc --lines)" = 2
}

for service in accounts profiles friends scraps media communities events moderation apps staff; do
  curl --fail-with-body --silent --show-error --output /dev/null \
    --request PUT "$connectors/$service/config" \
    --header 'Content-Type: application/json' --data @- <<JSON
{
  "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
  "database.hostname": "postgres",
  "database.user": "debezium",
  "database.password": "local",
  "database.dbname": "$service",
  "database.sslmode": "verify-full",
  "database.sslrootcert": "/run/identity/ca.pem",
  "topic.prefix": "debezium.$service",

  "plugin.name": "pgoutput",
  "slot.name": "debezium_$service",
  "publication.name": "outbox",
  "publication.autocreate.mode": "disabled",
  "table.include.list": "public.outbox",
  "snapshot.mode": "no_data",
  "tombstones.on.delete": "false",

  "heartbeat.interval.ms": "60000",
  "heartbeat.action.query": "SELECT pg_logical_emit_message(false, 'heartbeat', '')",
  "message.prefix.exclude.list": "heartbeat",

  "errors.retry.timeout": "-1",
  "errors.retry.delay.max.ms": "10000",

  "key.converter": "org.apache.kafka.connect.storage.StringConverter",
  "value.converter": "io.debezium.converters.BinaryDataConverter",
  "value.converter.delegate.converter.type": "org.apache.kafka.connect.json.JsonConverter",
  "value.converter.delegate.converter.type.schemas.enable": "false",

  "transforms": "outbox",
  "transforms.outbox.type": "io.debezium.transforms.outbox.EventRouter",
  "transforms.outbox.table.field.event.key": "key",
  "transforms.outbox.route.by.field": "topic",
  "transforms.outbox.route.topic.replacement": "\${routedByValue}"
}
JSON

  # A task that failed before, such as with the database away, only comes back when asked.
  tries=0
  until is_running "$service"; do
    tries=$((tries + 1))
    if [ $tries -gt 15 ]; then
      echo "Debezium could not follow the $service database:" >&2
      curl --silent "$connectors/$service/status" >&2
      exit 1
    fi
    sleep 2
    curl --silent --output /dev/null --request POST "$connectors/$service/restart?includeTasks=true&onlyFailed=true"
  done
done
