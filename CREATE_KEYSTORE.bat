@echo off
chcp 65001 >nul
setlocal
title Tao khoa ky (keystore) cho Elemental Merge
set "OUT=%USERPROFILE%\EM_keystore"
set "JKS=%OUT%\upload-keystore.jks"
set "ALIAS=upload"

echo ============================================================
echo  TAO KHOA KY UPLOAD cho Google Play  (chi lam 1 LAN DUY NHAT)
echo ============================================================
echo.
where keytool >nul 2>&1
if errorlevel 1 (
  echo [LOI] Khong tim thay keytool. Cai JDK 17 hoac 21 ^(vi du Temurin^) roi chay lai.
  pause
  exit /b 1
)
if exist "%JKS%" (
  echo [DUNG LAI] Da co khoa tai: %JKS%
  echo Khong ghi de de tranh MAT KHOA. Muon tao lai thi tu doi ten/xoa thu muc do, nhung neu app da len Play thi KHONG lam vay.
  pause
  exit /b 1
)
if not exist "%OUT%" mkdir "%OUT%"

echo Ban se duoc hoi:
echo   - Mat khau keystore (nhap 2 lan, TU DAT, dung ky tu de go, ghi lai o noi an toan)
echo   - Ho ten, to chuc, thanh pho... (go bat ky, co the bo trong bang cach Enter)
echo   - Mat khau khoa: bam Enter de dung CHUNG mat khau keystore (de nhat)
echo Khi go mat khau man hinh KHONG hien chu - do la binh thuong.
echo.
keytool -genkeypair -v -keystore "%JKS%" -alias %ALIAS% -keyalg RSA -keysize 4096 -validity 10000
if errorlevel 1 (
  echo.
  echo [LOI] Tao khoa that bai. Doc thong bao o tren.
  pause
  exit /b 1
)

REM Ma hoa base64 de dan vao GitHub Secret KEYSTORE_BASE64 (chi chua khoa da ma hoa bang mat khau cua ban)
certutil -f -encode "%JKS%" "%OUT%\tmp.b64" >nul
findstr /v /c:"-----" "%OUT%\tmp.b64" > "%OUT%\KEYSTORE_BASE64.txt"
del "%OUT%\tmp.b64" >nul 2>&1

(
echo HUONG DAN SAU KHI TAO KHOA
echo ==========================
echo 1^) SAO LUU file nay ra it nhat 2 noi ^(USB, drive rieng tu, quan ly mat khau^):
echo      %JKS%
echo    Mat khoa nay + mat mat khau = khong the cap nhat game len Play bang khoa nay nua ^(co the xin Google reset khoa upload, nhung phien phuc^).
echo 2^) GitHub repo ^> Settings ^> Secrets and variables ^> Actions ^> New repository secret. Tao 4 secret:
echo      KEYSTORE_BASE64   = dan toan bo noi dung file %OUT%\KEYSTORE_BASE64.txt
echo      KEYSTORE_PASSWORD = mat khau keystore ban vua dat
echo      KEY_ALIAS         = %ALIAS%
echo      KEY_PASSWORD      = mat khau khoa ^(neu Enter luc tao thi bang KEYSTORE_PASSWORD^)
echo 3^) Actions ^> Build Release AAB ^> Run workflow ^> tai artifact ElementalMerge-release-signed.
echo 4^) KHONG gui mat khau hay file .jks cho ai, KHONG dua vao repo/zip/chat.
echo 5^) Khi tao app tren Play Console nen de Play App Signing bat ^(mac dinh^); khoa nay chi la khoa UPLOAD.
) > "%OUT%\HUONG_DAN_KEYSTORE.txt"

echo.
echo ============================================================
echo  XONG. Khoa o: %JKS%
echo  Dang mo thu muc + huong dan. NHO SAO LUU file .jks ra 2 noi!
echo ============================================================
start "" notepad "%OUT%\HUONG_DAN_KEYSTORE.txt"
start "" explorer "%OUT%"
echo Tu dong dong cua so sau 15 giay...
timeout /t 15 /nobreak >nul
exit /b 0
