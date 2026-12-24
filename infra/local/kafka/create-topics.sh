#!/bin/sh
# Creates the topics the services use. Safe to run again: an existing topic is left alone.
set -eu

# Four at the same time: each one starts a Java of its own, and one after the other they take
# minutes.
create_all() {
  KAFKA_HEAP_OPTS=-Xmx128m xargs -P 4 -I LINE sh -c \
    '/opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --command-config /etc/orkult/admin.properties --create --if-not-exists LINE >/dev/null'
}

create_topic() {
  name=$1
  shift
  echo "--topic $name --partitions 3 --replication-factor 1 $*"
}

HOUR_MS=3600000
DAY_MS=86400000

{
  create_topic accounts
  create_topic profiles
  create_topic friends
  create_topic scraps
  create_topic testimonials
  create_topic media
  create_topic communities
  create_topic events
  # "Erased in X": each service's answer after someone leaves, which Contas counts.
  create_topic accounts.erasures
  # What people report, with a copy of it, from every service; and what the staff decided.
  create_topic reports
  create_topic moderation
  # What apps post to friends' updates, and the directory's changes, for Notificações and Busca.
  create_topic apps
  # A copy deleted for good is remembered for 14 days, so a late event cannot bring it back: the
  # events must be gone before that.
  create_topic messages --config retention.ms=$((7 * DAY_MS))
  # These carry the links that open an account: gone once the longest-lived link has expired.
  create_topic accounts.emails --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS
  # The links that open the staff's panel, just as short-lived.
  create_topic staff.emails --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS
  # Teasers and who likes whom: read once by Notificações, then gone.
  create_topic profiles.crushes --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS
  # Notices on their way to someone's inbox, some with the words of a teaser.
  create_topic messages.notices --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS
  # Albums shared by e-mail: each carries the secret that opens the album.
  create_topic media.shares --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS
  # Friends invited to a community, for Notificações.
  create_topic communities.invitations
  # The links that take someone into a validated community: each carries its secret.
  create_topic communities.validations --config retention.ms=$DAY_MS --config segment.ms=$HOUR_MS

  # Debezium's sign of life for each database it follows. Without this topic it waits forever,
  # and the events wait with it.
  for service in accounts profiles friends scraps media communities events moderation apps staff; do
    create_topic "__debezium-heartbeat.debezium.$service" --config retention.ms=$DAY_MS
  done
} | create_all
