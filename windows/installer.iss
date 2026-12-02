; Inno Setup script for CPS-Setup.exe. windows/build.py fills dist\CPS and runs this with
; /DHas_gcc_14_2=1 and so on for every compiler it copied.

#define AppName "CPS"
#define AppVersion "1.0"

[Setup]
AppId={{6F1C2B7E-3D2A-4E7B-9C61-8A0D5E2F4B13}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Minh Hoang Tran
AppPublisherURL=https://github.com/minhhoang2007/cps
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
; Installs for the current user, so no administrator prompt.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=..\dist
OutputBaseFilename=CPS-Setup
SetupIconFile=cps.ico
UninstallDisplayIcon={app}\CPS.exe
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2/ultra64
SolidCompression=yes
LZMAUseSeparateProcess=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes

[Types]
Name: "recommended"; Description: "Recommended (GCC 14.2, same as Codeforces G++23)"
Name: "all"; Description: "All compilers"
Name: "custom"; Description: "Choose compilers"; Flags: iscustom

[Components]
Name: "app"; Description: "CPS editor"; Types: recommended all custom; Flags: fixed
#ifdef Has_gcc_14_2
Name: "gcc142"; Description: "GCC 14.2, same version as Codeforces G++23 (recommended)"; Types: recommended all
#endif
#ifdef Has_gcc_13_2
Name: "gcc132"; Description: "GCC 13.2, same version as Codeforces G++20"; Types: all
#endif
#ifdef Has_gcc_latest
Name: "gcclatest"; Description: "GCC {#LatestVersion}, the newest version"; Types: all
#endif

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "..\dist\CPS\*"; Excludes: "\compilers"; DestDir: "{app}"; Components: app; Flags: recursesubdirs ignoreversion
#ifdef Has_gcc_14_2
Source: "..\dist\CPS\compilers\gcc-14.2\*"; DestDir: "{app}\compilers\gcc-14.2"; Components: gcc142; Flags: recursesubdirs ignoreversion
#endif
#ifdef Has_gcc_13_2
Source: "..\dist\CPS\compilers\gcc-13.2\*"; DestDir: "{app}\compilers\gcc-13.2"; Components: gcc132; Flags: recursesubdirs ignoreversion
#endif
#ifdef Has_gcc_latest
Source: "..\dist\CPS\compilers\gcc-latest\*"; DestDir: "{app}\compilers\gcc-latest"; Components: gcclatest; Flags: recursesubdirs ignoreversion
#endif

[InstallDelete]
; A compiler unticked when updating is removed, so Settings only lists what is installed.
#ifdef Has_gcc_14_2
Type: filesandordirs; Name: "{app}\compilers\gcc-14.2"; Check: not WizardIsComponentSelected('gcc142')
#endif
#ifdef Has_gcc_13_2
Type: filesandordirs; Name: "{app}\compilers\gcc-13.2"; Check: not WizardIsComponentSelected('gcc132')
#endif
#ifdef Has_gcc_latest
Type: filesandordirs; Name: "{app}\compilers\gcc-latest"; Check: not WizardIsComponentSelected('gcclatest')
#endif

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\CPS.exe"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\CPS.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\CPS.exe"; Description: "Open CPS"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Compiled programs and caches live under the user's CPS folder, not here; only clean our own folder.
Type: filesandordirs; Name: "{app}"

[Code]
function AnyCompilerSelected: Boolean;
begin
  Result := False;
#ifdef Has_gcc_14_2
  Result := Result or WizardIsComponentSelected('gcc142');
#endif
#ifdef Has_gcc_13_2
  Result := Result or WizardIsComponentSelected('gcc132');
#endif
#ifdef Has_gcc_latest
  Result := Result or WizardIsComponentSelected('gcclatest');
#endif
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = wpSelectComponents) and not AnyCompilerSelected then
  begin
    MsgBox('Choose at least one compiler. CPS needs one to build your code.', mbError, MB_OK);
    Result := False;
  end;
end;
