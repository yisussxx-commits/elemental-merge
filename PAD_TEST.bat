@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title Elemental Merge - Test tren Xiaomi Pad 6 (16:10 va 16:9)
rem Cach dung: cam Pad 6 bang cap USB (da bat Debug USB), chay file nay. Tuy chon: PAD_TEST.bat duong\dan\app.apk
set "PKG=com.elementalmerge.game"
set "APK=%~1"
if "%APK%"=="" set "APK=build\ElementalMerge-debug.apk"
set "OUT=build\padtest"

echo.
echo === Elemental Merge: test tren may that (16:10 goc va 16:9 gia lap) ===

rem ---- adb
if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "PATH=%LOCALAPPDATA%\Android\Sdk\platform-tools;%PATH%"
if defined ANDROID_HOME if exist "%ANDROID_HOME%\platform-tools\adb.exe" set "PATH=%ANDROID_HOME%\platform-tools;%PATH%"
where adb >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay adb. Cai Android Studio ^(SDK Platform-Tools^) roi chay lai.
  goto :fail
)
if not exist "%APK%" (
  echo [LOI] Khong thay file APK: %APK%
  echo       Build bang BUILD_WINDOWS.bat truoc, hoac keo file .apk vao PAD_TEST.bat.
  goto :fail
)

adb start-server >nul 2>nul
set "DEV="
for /f "skip=1 tokens=1,2" %%a in ('adb devices') do if "%%b"=="device" if not defined DEV set "DEV=%%a"
if not defined DEV (
  echo [LOI] Khong thay may nao. Cam cap, bat Debug USB, bam "Cho phep" tren may, roi chay lai.
  goto :fail
)
set "ANDROID_SERIAL=%DEV%"
echo May: %DEV%

if not exist "%OUT%" mkdir "%OUT%"
del /q "%OUT%\*.png" "%OUT%\*.txt" 2>nul

rem ---- thong tin may
> "%OUT%\info.txt" echo Elemental Merge - Pad test
>> "%OUT%\info.txt" echo model:
>> "%OUT%\info.txt" adb exec-out getprop ro.product.model
>> "%OUT%\info.txt" echo android:
>> "%OUT%\info.txt" adb exec-out getprop ro.build.version.release
>> "%OUT%\info.txt" echo sdk:
>> "%OUT%\info.txt" adb exec-out getprop ro.build.version.sdk
>> "%OUT%\info.txt" echo hyperos/miui:
>> "%OUT%\info.txt" adb exec-out getprop ro.mi.os.version.name
>> "%OUT%\info.txt" adb exec-out getprop ro.miui.ui.version.name
>> "%OUT%\info.txt" adb exec-out wm size
>> "%OUT%\info.txt" adb exec-out wm density

rem ---- kich thuoc vat ly -> tinh man 16:9 co cung canh dai
adb shell wm size reset >nul 2>nul
set "PS="
for /f "tokens=3" %%a in ('adb exec-out wm size ^| findstr /i "Physical"') do set "PS=%%a"
if not defined PS (
  echo [LOI] Khong doc duoc kich thuoc man hinh bang "wm size".
  goto :fail
)
for /f "tokens=1,2 delims=x" %%a in ("%PS%") do (set "PW=%%a" & set "PH=%%b")
set /a S=PW, L=PH
if !S! GTR !L! set /a S=PH, L=PW
set /a W169=(L*9/16)/2*2
echo Man hinh vat ly: %PS%  ^(canh ngan !S!, canh dai !L!^)  ->  16:9 gia lap: !W169!x!L!

rem ---- cai app (giu du lieu cu)
echo.
echo Cai dat %APK% ...
adb install -r -t "%APK%"
if errorlevel 1 goto :fail
adb logcat -c

echo.
echo ----------------------------------------------------------------------
echo BUOC THU CONG DUY NHAT: mo game tren may -^> Settings -^> Orientation = Auto
echo ^(de game xoay duoc theo lenh cua script^). Xong quay lai day, nhan phim bat ky.
echo ----------------------------------------------------------------------
adb shell am start -n %PKG%/.MainActivity >nul
pause >nul

adb shell wm size reset >nul
call :combo native_16x10 0 portrait
call :combo native_16x10 1 landscape
adb shell wm size !W169!x!L!
call :combo sim_16x9 0 portrait
call :combo sim_16x9 1 landscape
goto :done

:combo
rem %1=ten ti le  %2=user_rotation (0 doc, 1 ngang)  %3=ten huong
echo.
echo === %1 / %3 ===
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation %2
adb shell am force-stop %PKG%
adb shell am start -n %PKG%/.MainActivity >nul
timeout /t 8 /nobreak >nul
adb exec-out screencap -p > "%OUT%\%1_%3_1_home.png"
adb exec-out wm size > "%OUT%\%1_%3_wmsize.txt"
adb shell dumpsys gfxinfo %PKG% reset >nul 2>nul
echo Hay vao 1 tran: Campaign -^> Stage 1 -^> mua quan -^> FIGHT. Khi dang danh, nhan phim bat ky o day.
pause >nul
adb exec-out screencap -p > "%OUT%\%1_%3_2_play.png"
adb shell dumpsys gfxinfo %PKG% > "%OUT%\%1_%3_gfxinfo.txt"
goto :eof

:done
adb shell wm size reset >nul
adb shell settings put system user_rotation 0
adb shell settings put system accelerometer_rotation 1
adb logcat -d -v time > "%OUT%\logcat_full.txt"
adb logcat -d -v time *:E > "%OUT%\logcat_errors.txt"
adb shell dumpsys meminfo %PKG% > "%OUT%\meminfo.txt"
echo.
echo === XONG ===
echo Ket qua trong: %CD%\%OUT%
echo Da tra man hinh ve binh thuong. Gui thu muc nay cho Claude ^(hoac de nguyen, Claude doc duoc qua thu muc da gan^).
start "" explorer "%CD%\%OUT%"
echo Tu dong dong cua so sau 5 giay...
timeout /t 5 /nobreak >nul
exit /b 0

:fail
echo.
echo === DUNG LAI. Neu da lo doi kich thuoc man hinh, go: adb shell wm size reset ===
pause
exit /b 1
