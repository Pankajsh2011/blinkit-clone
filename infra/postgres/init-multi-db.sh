#!/bin/bash
set -e
for db in auth_db catalog_db inventory_db order_db delivery_db; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    CREATE DATABASE $db;
EOSQL
done
