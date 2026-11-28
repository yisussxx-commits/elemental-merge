@echo off
setlocal
cd /d "%~dp0"
title Elemental Merge - Build APK
echo.
echo === Elemental Merge: build APK debug ===
echo Thu muc du an: %CD%
echo.

rem ---- 1. Node.js
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay.
  goto :fail
)

rem ---- 2. Java: Gradle 8.11 khong chay duoc tren Java 24 tro len, can JDK 17 hoac 21
set "JDKOK="
for /d %%D in ("%ProgramFiles%\Java\jdk-17*" "%ProgramFiles%\Microsoft\jdk-17*" "%ProgramFiles%\Eclipse Adoptium\jdk-17*" "%ProgramFiles%\Java\jdk-21*" "%ProgramFiles%\Microsoft\jdk-21*" "%ProgramFiles%\Eclipse Adoptium\jdk-21*") do if exist "%%~D\bin\java.exe" set "JAVA_HOME=%%~D" & set "JDKOK=1"
if not defined JDKOK (
  echo [LOI] Khong tim thay JDK 17 hoac 21. May ban dang dung Java 25 nen Gradle bao loi.
  echo       Cai Temurin JDK 21 ^(ban .msi^) tai https://adoptium.net roi chay lai file nay.
  goto :fail
)
set "PATH=%JAVA_HOME%\bin;%PATH%"
echo JAVA_HOME: %JAVA_HOME%
java -version

rem ---- 3. Android SDK
set "SDK=%ANDROID_HOME%"
if not defined SDK set "SDK=%ANDROID_SDK_ROOT%"
if not defined SDK set "SDK=%LOCALAPPDATA%\Android\Sdk"
if not exist "%SDK%\platforms" (
  echo [LOI] Khong tim thay Android SDK tai: %SDK%
  echo       Mo Android Studio, chon More Actions, SDK Manager, cai "Android SDK Platform 36" va "Build-Tools 36.0.0", roi chay lai.
  goto :fail
)
if not exist "%SDK%\platforms\android-36" echo [CANH BAO] Chua co Android SDK Platform 36 - nen cai trong SDK Manager truoc.
set "SDKF=%SDK:\=/%"
> android\local.properties echo sdk.dir=%SDKF%
echo SDK: %SDK%

echo.
echo [1/4] Cai thu vien npm...
call npm ci --no-audit --no-fund
if errorlevel 1 goto :fail

echo.
echo [2/4] Dong bo ma web vao du an Android...
call node scripts\sync-web.mjs
if errorlevel 1 goto :fail
call npx cap sync android
if errorlevel 1 goto :fail

echo.
echo [3/4] Build APK bang Gradle. Lan dau phai tai Gradle va thu vien, mat 5 den 15 phut. Dung tat cua so.
pushd android
call gradlew.bat --no-daemon assembleDebug
if errorlevel 1 (
  popd
  goto :fail
)
popd

echo.
echo [4/4] Sao chep APK...
if not exist build mkdir build
for %%F in (android\app\build\outputs\apk\debug\*.apk) do copy /y "%%F" "build\ElementalMerge-debug.apk" >nul
if not exist "build\ElementalMerge-debug.apk" goto :fail

echo.
echo === XONG ===
echo File APK: %CD%\build\ElementalMerge-debug.apk
start "" explorer "%CD%\build"
echo Tu dong dong cua so sau 5 giay...
timeout /t 5 /nobreak >nul
exit /b 0

:fail
echo.
echo === BUILD THAT BAI. Chup man hinh phan loi o tren va gui lai cho Claude. ===
pause
exit /b 1
