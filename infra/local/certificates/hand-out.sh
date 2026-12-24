#!/bin/sh
# Copies the certificates to the volume the containers read, where each piece finds only its own,
# owned by the user it runs as and closed to everybody else: the databases refuse a key that
# others can read, and a folder of the computer cannot always say whose a file is.
set -eu

hand_out() {
  user=$1
  shift
  for name in "$@"; do
    mkdir -p "/given/$name"
    for file in ca.pem cert.pem key.pem identity.pem; do
      given="/given/$name/$file"
      cmp -s "/identities/$name/$file" "$given" && continue
      # In one move: a piece that is starting now finds the old one or the new one, never none.
      cp "/identities/$name/$file" "$given.new"
      chmod 400 "$given.new"
      chown "$user:$user" "$given.new"
      mv -f "$given.new" "$given"
    done
    chown "$user:$user" "/given/$name"
    chmod 500 "/given/$name"
  done
}

hand_out 70 postgres
hand_out 101 envoy
hand_out 999 cassandra redis
hand_out 1000 kafka opensearch seaweedfs mailpit
hand_out 1001 debezium
