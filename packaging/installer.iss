#ifndef MyVersion
  #define MyVersion "0.1.0"
#endif

[Setup]
AppId={{DA69C78A-0801-4629-AD15-07B7C76177D7}
AppName=Sift
AppVersion={#MyVersion}
AppVerName=Sift {#MyVersion}
AppPublisher=Sneg HQ
AppPublisherURL=https://github.com/SnegOwo
DefaultDirName={localappdata}\Programs\Sift
DefaultGroupName=Sift
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
OutputDir=..\release
OutputBaseFilename=Sift-{#MyVersion}-win-x64-setup
SetupIconFile=Sift.ico
UninstallDisplayIcon={app}\Sift.exe
UninstallDisplayName=Sift
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
LicenseFile=..\release\payload\LICENSE
CloseApplications=force
RestartApplications=no
VersionInfoCompany=Sneg HQ
VersionInfoDescription=Sift installer
VersionInfoProductName=Sift
VersionInfoProductVersion={#MyVersion}
VersionInfoVersion={#MyVersion}.0

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked
Name: "startup"; Description: "Start Sift with Windows"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Files]
Source: "..\release\payload\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Sift"; Filename: "{app}\Sift.exe"; IconFilename: "{app}\Sift.ico"
Name: "{autoprograms}\Uninstall Sift"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Sift"; Filename: "{app}\Sift.exe"; IconFilename: "{app}\Sift.ico"; Tasks: desktopicon
Name: "{userstartup}\Sift"; Filename: "{app}\Sift.exe"; Parameters: "--startup"; IconFilename: "{app}\Sift.ico"; Tasks: startup

[Run]
Filename: "{app}\Sift.exe"; Description: "Start Sift"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if SuppressibleMsgBox('Remove Sift settings, encrypted tokens and cached data as well?', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      DelTree(ExpandConstant('{localappdata}\Sift'), True, True, True);
  end;
end;
