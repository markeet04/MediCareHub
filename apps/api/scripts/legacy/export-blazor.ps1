<#
  Exports the legacy Blazor HMS database (SQL Server) to JSON, one file per table,
  for import-blazor.ts. Read-only: nothing in SQL Server is changed.

    powershell -File scripts/legacy/export-blazor.ps1 [-Server "localhost\SQLEXPRESS"] [-Database HospitalManagementSystem] [-Out scripts/legacy/data]

  Uses Windows authentication, as the Blazor app's connection string does.
#>
param(
  [string]$Server = 'localhost\SQLEXPRESS',
  [string]$Database = 'HospitalManagementSystem',
  [string]$Out = (Join-Path $PSScriptRoot 'data')
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$tables = 'Users', 'Roles', 'UserRoles', 'AdminProfiles', 'DoctorProfiles', 'ReceptionistProfiles', 'LabTechnicianProfiles',
  'PatientProfiles', 'Appointments', 'PatientHistory', 'DoctorNotes', 'LabOrders', 'Reports', 'ActivityLogs', 'Notifications'

$conn = New-Object System.Data.SqlClient.SqlConnection "Server=$Server;Database=$Database;Integrated Security=True;TrustServerCertificate=True"
$conn.Open()
try {
  foreach ($t in $tables) {
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = "SELECT * FROM dbo.[$t] FOR JSON PATH, INCLUDE_NULL_VALUES"
    $reader = $cmd.ExecuteReader()
    # SQL Server splits a FOR JSON result across rows of ~2 KB; join them back.
    $sb = New-Object System.Text.StringBuilder
    while ($reader.Read()) { [void]$sb.Append($reader.GetString(0)) }
    $reader.Close()
    $json = $sb.ToString()
    if (-not $json) { $json = '[]' }
    [System.IO.File]::WriteAllText((Join-Path $Out "$t.json"), $json, (New-Object System.Text.UTF8Encoding $false))
    Write-Host ("{0,-22} {1,5} rows" -f $t, (ConvertFrom-Json $json).Count)
  }
}
finally {
  $conn.Close()
}
Write-Host "Exported to $Out"
