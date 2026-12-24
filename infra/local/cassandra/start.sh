#!/bin/bash
# Turns on what Cassandra leaves off: encryption, with a certificate on both sides. Then starts it
# as its image does.
set -eu
config=/etc/cassandra/cassandra.yaml

# Always from the file of the image: after a restart this one has been changed already.
test -f "$config.original" || cp "$config" "$config.original"
cp "$config.original" "$config"

sed -i '/^client_encryption_options:/,/^[a-z_]*:/ {
  s/^  enabled:.*/  enabled: true/
  s|^  keystore:.*|  keystore: /run/identity/identity.pem\n  truststore: /run/identity/ca.pem\n  ssl_context_factory:\n    class_name: org.apache.cassandra.security.PEMBasedSslContextFactory|
  s/^  require_client_auth:.*/  require_client_auth: true/
}' "$config"

exec docker-entrypoint.sh cassandra -f
