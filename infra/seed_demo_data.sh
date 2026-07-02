#!/bin/bash
# Seeds a dark store, categories, products, and stock so you can test the
# full flow end-to-end without manually clicking through the admin dashboard.
set -e
GATEWAY=${GATEWAY_URL:-http://localhost:8000}

echo "Creating dark store..."
STORE=$(curl -s -X POST $GATEWAY/catalog/dark-stores -H "Content-Type: application/json" -d '{
  "name": "TazaMart Bandra Dark Store",
  "lat": 19.0596, "lng": 72.8295,
  "address": "Linking Road, Bandra West, Mumbai",
  "service_radius_km": 4
}')
STORE_ID=$(echo $STORE | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Dark store: $STORE_ID"

echo "Creating category..."
CATEGORY=$(curl -s -X POST $GATEWAY/catalog/categories -H "Content-Type: application/json" -d '{"name": "Fruits & Vegetables", "display_order": 1}')
CATEGORY_ID=$(echo $CATEGORY | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Category: $CATEGORY_ID"

echo "Creating products..."
PRODUCT=$(curl -s -X POST $GATEWAY/catalog/products -H "Content-Type: application/json" -d "{
  \"name\": \"Fresh Bananas\", \"category_id\": \"$CATEGORY_ID\",
  \"unit\": \"6 pcs\", \"mrp\": 60, \"selling_price\": 45
}")
PRODUCT_ID=$(echo $PRODUCT | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Product: $PRODUCT_ID"

echo "Setting stock..."
curl -s -X POST $GATEWAY/inventory/stock/upsert -H "Content-Type: application/json" -d "{
  \"dark_store_id\": \"$STORE_ID\", \"product_id\": \"$PRODUCT_ID\",
  \"quantity\": 100, \"reorder_threshold\": 10
}" > /dev/null

echo ""
echo "Done. Dark store ($STORE_ID) is now live near lat=19.0596, lng=72.8295 with 1 stocked product."
echo "Open the customer app and search — or add more products/categories via the admin dashboard."
