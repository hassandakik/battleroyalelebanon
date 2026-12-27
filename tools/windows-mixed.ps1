# Windows counterpart of the mixed-load exercise for a two-CPU machine.
# Use two concurrent browser contexts during each HTTP run. The two
# browser suites are sequential to avoid opening four software renderers.
param([Parameter(Mandatory=$true)][string]$Destination,[switch]$SeparateCpus,[switch]$EnduranceOnly)
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
$prior=$env:OUT
try {
 $env:OUT=(New-Item -ItemType Directory -Force $Destination).FullName
 $node=(Get-Command node.exe).Source
 if($SeparateCpus -and [Environment]::ProcessorCount -lt 2){throw 'Requires two logical CPUs'}
 $failed=@()
 $runs=if($EnduranceOnly){@('endurance')}else{@('ordinary','endurance')}
 foreach($name in $runs){
   $paramsList=@('tests/load.js')
   $flags=@()
   if($name -eq 'endurance'){$paramsList+='--endurance';$flags+='--squads'}
   $log=Join-Path $env:OUT $name
   $driver=Start-Process -WindowStyle Hidden -FilePath $node -ArgumentList $paramsList -PassThru -RedirectStandardOutput "$log.log" -RedirectStandardError "$log.err"
   try{
     if($SeparateCpus){
       $driver.ProcessorAffinity=[IntPtr]1
       if($driver.ProcessorAffinity.ToInt64() -ne 1){throw 'HTTP CPU binding failed'}
       Write-Output 'HTTP driver assigned to CPU 0'
     }
     Write-Output "$name started $(Get-Date -Format o)"
     & "$PSScriptRoot/windows-browser.ps1" -Test multiround -Flags $flags -SecondCpu:$SeparateCpus
   }catch{
     Write-Output $_
     $failed+="$name browser"
   }finally{
     Write-Output "$name browsers done $(Get-Date -Format o)"
     $driver.WaitForExit()
     if($driver.ExitCode -ne 0){$failed+="$name HTTP"}
     Get-Content "$log.log","$log.err"
     Write-Output "$name HTTP ended $($driver.ExitTime.ToString('o'))"
     foreach($ext in 'log','err'){
       $raw=Join-Path $env:OUT "multiround-0.$ext"
       if(Test-Path -LiteralPath $raw){Copy-Item -LiteralPath $raw -Destination "$log-browser.$ext"}
     }
   }
 }
 if($failed.Count){throw "Mixed test failures $failed"}
}finally{$env:OUT=$prior;Pop-Location}
