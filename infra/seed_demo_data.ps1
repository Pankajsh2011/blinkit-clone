$Gateway = "http://localhost:8000"

Write-Host "Creating dark store..."
$StoreBody = @{
    name = "TazaMart Bandra Dark Store"
    lat = 19.0596
    lng = 72.8295
    address = "Linking Road, Bandra West, Mumbai"
    service_radius_km = 4
} | ConvertTo-Json

$Store = Invoke-RestMethod -Uri "$Gateway/catalog/dark-stores" -Method Post -Body $StoreBody -ContentType "application/json"
$StoreId = $Store.id
Write-Host "Dark store: $StoreId"

Write-Host "Creating category..."
$CategoryBody = @{
    name = "Fruits & Vegetables"
    display_order = 1
} | ConvertTo-Json

$Category = Invoke-RestMethod -Uri "$Gateway/catalog/categories" -Method Post -Body $CategoryBody -ContentType "application/json"
$CategoryId = $Category.id
Write-Host "Category: $CategoryId"

Write-Host "Creating products..."
$ProductBody = @{
    name = "Fresh Bananas"
    category_id = $CategoryId
    unit = "6 pcs"
    mrp = 60
    selling_price = 45
} | ConvertTo-Json

$Product = Invoke-RestMethod -Uri "$Gateway/catalog/products" -Method Post -Body $ProductBody -ContentType "application/json"
$ProductId = $Product.id
Write-Host "Product: $ProductId"

Write-Host "Setting stock..."
$StockBody = @{
    dark_store_id = $StoreId
    product_id = $ProductId
    quantity = 100
    reorder_threshold = 10
} | ConvertTo-Json

Invoke-RestMethod -Uri "$Gateway/inventory/stock/upsert" -Method Post -Body $StockBody -ContentType "application/json" | Out-Null

Write-Host ""
Write-Host "Done. Dark store ($StoreId) is now live near lat=19.0596, lng=72.8295 with 1 stocked product."
Write-Host "Open the customer app and search or add more products/categories via the admin dashboard."
