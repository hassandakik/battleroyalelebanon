# Run one Playwright check with a local browser. On a two-core Windows
# machine, a software GPU process at AboveNormal can starve the test driver.
# This launcher only changes the priority of its own browser's GPU process.
param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-z0-9-]+$')][string]$Test,
 [ValidateSet('0','1')][string]$Gpu='0',
 [switch]$SecondCpu,
 [ValidatePattern('^--[a-z0-9-]+$')][string[]]$Flags=@()
)
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $env:GPU=$Gpu
 $env:URL=([uri](Resolve-Path dist/Lebanon-Training.html).Path).AbsoluteUri
 if(!$env:CHROME){
  $env:CHROME=node -p "require('playwright').chromium.executablePath()"
 }
 $browser=(Resolve-Path -LiteralPath $env:CHROME).Path
 $env:CHROME=$browser
 if(!$env:OUT){$env:OUT=Join-Path (Get-Location) 'test-results'}
 New-Item -ItemType Directory -Force $env:OUT | Out-Null
 $path="tests/$Test.js"
 if(!(Test-Path -LiteralPath $path)){throw "No such test $path"}
 $log=Join-Path $env:OUT "$Test-$Gpu"
 $node=(Get-Command node.exe).Source
 $runner=Start-Process -FilePath $node -WindowStyle Hidden -ArgumentList (@($path)+$Flags) -PassThru -RedirectStandardOutput "$log.log" -RedirectStandardError "$log.err"
 if($SecondCpu){
   $runner.ProcessorAffinity=[IntPtr]2
   if($runner.ProcessorAffinity.ToInt64() -ne 2){throw 'Browser CPU binding failed'}
   Write-Output 'Browser driver assigned to CPU 1'
 }
 while(!$runner.WaitForExit(500)){
  $children=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($runner.Id)" -ErrorAction SilentlyContinue
  foreach($child in $children){
   if($child.ExecutablePath -ne $browser){continue}
   $sub=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($child.ProcessId)" -ErrorAction SilentlyContinue
   foreach($item in $sub){
    if($item.ExecutablePath -ne $browser -or $item.CommandLine -notmatch '--type=gpu-process'){continue}
    $p=Get-Process -Id $item.ProcessId -ErrorAction SilentlyContinue
    if($p -and $p.Path -eq $browser -and $p.PriorityClass -eq 'AboveNormal'){
      try{$p.PriorityClass='BelowNormal'}catch{Write-Warning $_}
    }
   }
  }
 }
 $runner.WaitForExit()
 Get-Content "$log.log","$log.err"
 if($runner.ExitCode -ne 0){throw "$Test failed with exit code $($runner.ExitCode)"}
}finally{Pop-Location}
