' NOVIVO GENESIS Watchdog launcher — bắt buộc quyền Administrator.
Option Explicit

Function IsAdministrator(sh)
    ' sh.Run voi windowStyle=0 chay an hoan toan; sh.Exec se nhay cua so console den.
    Dim code
    On Error Resume Next
    code = sh.Run("cmd.exe /d /c fltmc >nul 2>&1", 0, True)
    IsAdministrator = (Err.Number = 0 And code = 0)
    On Error GoTo 0
End Function

Dim fso, shell, app, root, pythonw, watchdog, command
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
Set app = CreateObject("Shell.Application")

root = fso.GetParentFolderName(WScript.ScriptFullName)
pythonw = root & "\backend\venv\Scripts\pythonw.exe"
watchdog = root & "\backend\watchdog_tray.py"

If Not IsAdministrator(shell) Then
    app.ShellExecute "wscript.exe", Chr(34) & WScript.ScriptFullName & Chr(34), root, "runas", 1
    WScript.Quit 0
End If

If Not fso.FileExists(pythonw) Then
    MsgBox "Không tìm thấy Python venv:" & vbCrLf & pythonw, vbCritical, "NOVIVO GENESIS Watchdog"
    WScript.Quit 1
End If
If Not fso.FileExists(watchdog) Then
    MsgBox "Không tìm thấy Watchdog:" & vbCrLf & watchdog, vbCritical, "NOVIVO GENESIS Watchdog"
    WScript.Quit 1
End If

command = Chr(34) & pythonw & Chr(34) & " " & Chr(34) & watchdog & Chr(34)
shell.Run command, 0, False
