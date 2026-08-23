' NOVIVO GENESIS Watchdog launcher — bắt buộc quyền Administrator.
Option Explicit

Function IsAdministrator(sh)
    Dim exec, output
    On Error Resume Next
    Set exec = sh.Exec("cmd.exe /d /c fltmc")
    output = exec.StdOut.ReadAll & exec.StdErr.ReadAll
    IsAdministrator = (exec.ExitCode = 0)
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
