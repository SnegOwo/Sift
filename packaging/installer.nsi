Unicode true

!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "0.1.0"
!endif
!ifndef PAYLOAD
  !define PAYLOAD "..\release\payload"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\release\Sift-Setup.exe"
!endif
!ifndef APP_ICON
  !define APP_ICON "Sift.ico"
!endif

Name "Sift"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Sift"
InstallDirRegKey HKCU "Software\Sift" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Sift"
ShowInstDetails nevershow
ShowUninstDetails nevershow

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Sift"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Sift installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Sneg HQ"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 Sneg HQ"

!define MUI_ICON "${APP_ICON}"
!define MUI_UNICON "${APP_ICON}"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Sift.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start Sift"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Sift" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*.*"

  CreateDirectory "$SMPROGRAMS\Sift"
  CreateShortCut "$SMPROGRAMS\Sift\Sift.lnk" "$INSTDIR\Sift.exe" "" "$INSTDIR\Sift.exe" 0
  CreateShortCut "$SMPROGRAMS\Sift\Uninstall Sift.lnk" "$INSTDIR\Uninstall.exe"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\Sift" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "DisplayName" "Sift"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "Publisher" "Sneg HQ"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "DisplayIcon" "$INSTDIR\Sift.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift" "NoRepair" 1
SectionEnd

Section /o "Start Sift with Windows" SecStartup
  CreateShortCut "$SMSTARTUP\Sift.lnk" "$INSTDIR\Sift.exe" "--startup" "$INSTDIR\Sift.exe" 0
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\Sift\Sift.lnk"
  Delete "$SMPROGRAMS\Sift\Uninstall Sift.lnk"
  RMDir "$SMPROGRAMS\Sift"
  Delete "$DESKTOP\Sift.lnk"
  Delete "$SMSTARTUP\Sift.lnk"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sift"
  DeleteRegKey HKCU "Software\Sift"

  RMDir /r "$INSTDIR"

  MessageBox MB_YESNO|MB_ICONQUESTION "Remove Sift settings, tokens and cached data as well?" IDNO KeepData
  RMDir /r "$LOCALAPPDATA\Sift"
  KeepData:
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "Sift, its Node runtime and the local inbox UI."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartup} "Start Sift hidden in the tray when you sign in to Windows."
!insertmacro MUI_FUNCTION_DESCRIPTION_END
