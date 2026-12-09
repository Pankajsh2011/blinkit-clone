@echo off
set "JAVA_HOME=M:\new\android studio\jbr"
set "PATH=%JAVA_HOME%\bin;%PATH%"

echo ===========================================
echo 1. Building FreshTokry Customer App APK
echo ===========================================
cd /d F:\blinkit-clone\frontend\customer-app
call npx cap sync android
cd /d F:\blinkit-clone\frontend\customer-app\android
call gradlew.bat --stop
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo Customer App Build Failed!
    exit /b %errorlevel%
)

if not exist "F:\blinkit-clone\APKs" mkdir "F:\blinkit-clone\APKs"
if not exist "F:\blinkit-clone\frontend\customer-app\public\downloads" mkdir "F:\blinkit-clone\frontend\customer-app\public\downloads"
copy /y "app\build\outputs\apk\debug\app-debug.apk" "F:\blinkit-clone\APKs\FreshTokry-Customer.apk"
copy /y "app\build\outputs\apk\debug\app-debug.apk" "F:\blinkit-clone\frontend\customer-app\public\downloads\FreshTokry-Customer.apk"
echo Customer APK copied to APKs and public\downloads

echo ===========================================
echo 2. Building FreshTokry Partner Delivery APK
echo ===========================================
cd /d F:\blinkit-clone\frontend\delivery-app
call npx cap sync android
cd /d F:\blinkit-clone\frontend\delivery-app\android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo Delivery App Build Failed!
    exit /b %errorlevel%
)

copy /y "app\build\outputs\apk\debug\app-debug.apk" "F:\blinkit-clone\APKs\FreshTokry-Partner.apk"
copy /y "app\build\outputs\apk\debug\app-debug.apk" "F:\blinkit-clone\frontend\customer-app\public\downloads\FreshTokry-Partner.apk"
echo Partner APK copied to APKs and public\downloads

echo ===========================================
echo 3. Building FreshTokry Admin Dashboard APK
echo ===========================================
cd /d F:\blinkit-clone\frontend\admin-dashboard
call npx cap sync android
cd /d F:\blinkit-clone\frontend\admin-dashboard\android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo Admin Dashboard Build Failed!
    exit /b %errorlevel%
)

copy /y "app\build\outputs\apk\debug\app-debug.apk" "F:\blinkit-clone\APKs\FreshTokry-Admin.apk"
echo Admin APK copied to F:\blinkit-clone\APKs\FreshTokry-Admin.apk

echo ===========================================
echo ALL 3 APKS BUILT SUCCESSFULLY!
echo ===========================================
dir "F:\blinkit-clone\APKs\*.apk"
