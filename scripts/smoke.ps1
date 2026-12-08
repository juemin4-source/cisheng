# Build and test a temporary, uniquely named copy. Never install over or clear the user's journal.
param([Parameter(Mandatory=$true)][string] $Target, [string] $Studio = $env:DEVECO_STUDIO_HOME, [string] $Screenshots, [ValidateSet('All','FutureLinks','InviteDelivery','ChatDrawers','Settings','DailyMail','DiaryTyping','NativeLetters','BatchTwo','FutureAnswers','HistoryBatch','MotionBatch','MobileMicro','ScrollSpring','MessageActions','FavoritesHub','SharedEntry','MyLifeQuestion','ContactReminder','NearPlans','CleaningForm','QuickRecords','RoundedSurfaces','FutureHome','Scene471')][string] $Scenario = 'All')
$ErrorActionPreference = 'Stop'
if (!$Studio) { $Studio = 'G:\Huawei\DevEco Studio' }
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$hdc = Join-Path $Studio 'sdk/default/openharmony/toolchains/hdc.exe'
function Assert-SceneTarget {
  if ($Scenario -eq 'Scene471') { & (Join-Path $PSScriptRoot 'assert-smoke-emulator.ps1') -Target $Target }
}
Assert-SceneTarget
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$testName = 'this-life-smoke-' + [Guid]::NewGuid().ToString('n')
$testDir = Join-Path $tempRoot $testName
$bundle = 'com.thislife.journal.smoke' + [DateTime]::UtcNow.Ticks
New-Item -ItemType Directory -Path (Join-Path $testDir 'entry') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $testDir 'scripts') | Out-Null
foreach ($n in @('AppScope','hvigor','build-profile.json5','hvigorfile.ts','oh-package.json5')) {
  Copy-Item -LiteralPath (Join-Path $root $n) -Destination $testDir -Recurse
}
foreach ($n in @('src','build-profile.json5','hvigorfile.ts','oh-package.json5')) {
  Copy-Item -LiteralPath (Join-Path $root "entry/$n") -Destination (Join-Path $testDir 'entry') -Recurse
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'build.ps1') -Destination (Join-Path $testDir 'scripts')
$p=Join-Path $testDir 'AppScope/app.json5'; $profile=Get-Content -Raw -Encoding utf8 -LiteralPath $p | ConvertFrom-Json
$profile.app.bundleName=$bundle; $profile | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 -LiteralPath $p
# The disposable application must not use the production signing profile (different bundle name).
$smokeProfile = Join-Path $testDir 'build-profile.json5'
$smokeConfig = Get-Content -Raw -Encoding utf8 -LiteralPath $smokeProfile
$smokeConfig = $smokeConfig -replace '(?m)^\s*"signingConfig"\s*:\s*"[^"]+",?\s*$', ''
$smokeConfig = $smokeConfig -replace '(?ms)"signingConfigs"\s*:\s*\[.*?\](?=\s*[,}])', '"signingConfigs": []'
Set-Content -Encoding utf8 -LiteralPath $smokeProfile -Value $smokeConfig
# A clock fixture is compiled into the temporary copy only. No host or device clock changes.
if ($Scenario -eq 'FavoritesHub') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'
  if (!$source.Contains($anchor) -or !$source.Contains('now: () => Date.now(), id: () => key()')) { throw 'Favorites fixture anchors have moved.' }
  $source = $source.Replace($anchor, "      let favoriteClock=0;`n$anchor")
  $source = $source.Replace('now: () => Date.now(), id: () => key()', 'now: () => favoriteClock || Date.now(), id: () => key()')
  $pos = $source.IndexOf('      this.journal = this.application.ownerView();', $source.IndexOf($anchor))
  if ($pos -lt 0) { throw 'Favorites fixture seed anchor has moved.' }
  $source = $source.Insert($pos, @'
      if (!this.application.ownerView().notes.some((n:LifeNote):boolean=>n.text==='OldFavorite')) {
        const base=Date.now()-42*86400000;
        favoriteClock=base;
        const old=this.application.runOwner({op:'send_message',roomId:'life',text:'OldFavorite'});
        favoriteClock=base+86400000;
        const next=this.application.runOwner({op:'send_message',roomId:'books',text:'NewerMessage'});
        favoriteClock=base+2*86400000;
        const former=this.application.runOwner({op:'favorite_message',targetId:next.entityId,done:true});
        favoriteClock=base+3*86400000;
        const latest=this.application.runOwner({op:'favorite_message',targetId:old.entityId,done:true});
        if(old.code!=='OK'||next.code!=='OK'||former.code!=='OK'||latest.code!=='OK')throw new Error('favorites fixture failed');
      }
      favoriteClock=0;

'@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'MessageActions') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $pos = $source.IndexOf('      this.journal = this.application.ownerView();', $source.IndexOf('      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'))
  if ($pos -lt 0) { throw 'Message actions fixture anchor has moved.' }
  $source = $source.Insert($pos, @'
      if (!this.application.ownerView().notes.some((n:LifeNote):boolean=>n.text==='LongPressSource')) {
        const msg=this.application.runOwner({op:'send_message',roomId:'life',text:'LongPressSource'});
        const counter=this.application.runOwner({op:'save_counter',chatCounter:{id:'',title:'LongPressCount',unit:'items',mode:'sum',initial:0,step:1,revision:0,disabled:false}});
        const count=this.application.runOwner({op:'add_count_event',roomId:'life',targetId:counter.entityId,capacity:1});
        const place=this.application.runOwner({op:'capture_chat_record',title:'LongPressKeys',roomId:'life',captureRecord:{kind:'thing',detail:'Entrance',comment:'',dueAt:0,objectId:''}});
        if(msg.code!=='OK'||counter.code!=='OK'||count.code!=='OK'||place.code!=='OK')throw new Error('message fixture failed');
      }

'@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'MobileMicro') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.journal = this.application.ownerView();'
  $pos = $source.IndexOf($anchor, $source.IndexOf('      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'))
  if ($pos -lt 0) { throw 'Mobile motion fixture anchor has moved.' }
  $source = $source.Insert($pos, @'
      if (!this.application.ownerView().notes.some((n:LifeNote):boolean=>n.text==='MotionChatFirst')) {
        for(let i=0;i<35;i++) {
          const note=this.application.runOwner({op:'send_message',roomId:'life',text:i===0?'MotionChatFirst':i===34?'MotionChatLatest':'MotionChatRow'+i});
          if(note.code!=='OK')throw new Error('mobile motion chat fixture failed');
        }
        const g=this.application.runOwner({op:'save_want_dream',title:'MotionDreamDetail'});
        if(g.code!=='OK')throw new Error('mobile motion dream fixture failed');
        for(let i=0;i<22;i++) {
          const dream=this.application.runOwner({op:'save_want_dream',title:'MotionDreamRow'+i});
          const task=this.application.runOwner({op:'save_want_item',title:'MotionNestedGoal'+i,itemKind:'goal'});
          if(dream.code!=='OK'||task.code!=='OK')throw new Error('mobile motion list fixture failed');
          const link=this.application.runOwner({op:'link_want_dream',targetId:g.entityId,destinationId:task.entityId,itemKind:'goal',done:true});
          if(link.code!=='OK')throw new Error('mobile motion link fixture failed');
        }
      }

'@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'MotionBatch') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'
  if (!$source.Contains($anchor) -or !$source.Contains('now: () => Date.now(), id: () => key()')) { throw 'Smoke fixture anchors have moved.' }
  $source = $source.Replace($anchor, @"
      const evening = new Date(); evening.setHours(21,1,0,0);
      let motionFixtureTime=evening.getTime();
      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {
"@)
  $source = $source.Replace('now: () => Date.now(), id: () => key()', 'now: () => motionFixtureTime || Date.now(), id: () => key()')
  $pos = $source.IndexOf('      this.journal = this.application.ownerView();', $source.IndexOf('const evening'))
  if ($pos -lt 0) { throw 'Smoke seed anchor has moved.' }
  $source = $source.Insert($pos, @"
      if (motionFixtureTime && !this.application.ownerView().mail) this.application.refreshMail();
      motionFixtureTime=0;

"@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'InviteDelivery') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'
  if (!$source.Contains($anchor) -or !$source.Contains('now: () => Date.now(), id: () => key()')) { throw 'Smoke clock fixture anchors have moved.' }
  $source = $source.Replace($anchor, @'
      const fixtureDay = new Date(); fixtureDay.setHours(11,0,0,0);
      let testTime = fixtureDay.getTime() - 8 * 86400000;
      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {
'@)
  $source = $source.Replace('now: () => Date.now(), id: () => key()', 'now: () => testTime, id: () => key()')
  $anchor = '      this.journal = this.application.ownerView();'
  $pos = $source.IndexOf($anchor, $source.IndexOf('const fixtureDay'))
  if ($pos -lt 0) { throw 'Smoke seed anchor has moved.' }
  $source = $source.Insert($pos, @'
      if (!this.application.ownerView().future) {
        const bind = this.application.runOwner({ op: 'bind_observation_source', targetId: 'books', title: 'Fixture read books', roomId: 'life', mode: 'new', mergeSources: false });
        const rule = this.application.runOwner({ op: 'set_observation_invites', targetId: 'books', roomId: 'work', recordInvite: true, repeatInvite: false, days: 180 });
        const optIn = this.application.runOwner({ op: 'set_observation_invite_budget', done: true });
        if (bind.code !== 'OK' || rule.code !== 'OK' || optIn.code !== 'OK') throw new Error('smoke invite fixture failed');
      }
      testTime = fixtureDay.getTime();

'@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'ChatDrawers') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'
  if (!$source.Contains($anchor) -or !$source.Contains('now: () => Date.now(), id: () => key()')) { throw 'Smoke clock fixture anchors have moved.' }
  $source = $source.Replace($anchor, @'
      const loadedAt=Date.now(), evening=new Date(loadedAt);evening.setHours(21,0,0,0);
      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {
'@)
  $source = $source.Replace('now: () => Date.now(), id: () => key()', 'now: () => evening.getTime()+Date.now()-loadedAt, id: () => key()')
  $anchor = '      this.journal = this.application.ownerView();'
  $pos = $source.IndexOf($anchor, $source.IndexOf('const loadedAt'))
  if ($pos -lt 0) { throw 'Smoke seed anchor has moved.' }
  $source = $source.Insert($pos, @'
      if (!this.application.ownerView().proactive) {
        const prefs=this.application.runOwner({op:'set_greetings',greetings:{morning:{enabled:false,start:420,end:600},evening:{enabled:true,start:1260,end:1410},diaryInvitation:true}});
        if (prefs.code!=='OK') throw new Error('smoke diary fixture failed');
      }

'@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
if ($Scenario -eq 'NativeLetters') {
  $index = Join-Path $testDir 'entry/src/main/ets/pages/Index.ets'
  $source = Get-Content -Raw -Encoding utf8 -LiteralPath $index
  $anchor = '      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {'
  if (!$source.Contains($anchor) -or !$source.Contains('now: () => Date.now(), id: () => key()')) { throw 'Smoke clock fixture anchors have moved.' }
  $source = $source.Replace($anchor, @"
      const fixtureDay=new Date(); fixtureDay.setHours(11,0,0,0);
      const old=new Date(fixtureDay.getTime()); old.setDate(old.getDate()-41);
      const due=new Date(fixtureDay.getTime()); due.setDate(due.getDate()-1);
      let testTime=old.getTime();
      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {
"@)
  $source = $source.Replace('now: () => Date.now(), id: () => key()', 'now: () => testTime, id: () => key()')
  $anchor = '      this.journal = this.application.ownerView();'
  $pos = $source.IndexOf($anchor, $source.IndexOf('const fixtureDay'))
  if ($pos -lt 0) { throw 'Smoke seed anchor has moved.' }
  $source = $source.Insert($pos, @"
      if (!this.application.ownerView().mail) {
        const note=this.application.runOwner({op:'send_message',roomId:'life',text:'FixtureRecall'});
        const mark=this.application.runOwner({op:'mark_diary_source',targetId:note.entityId,done:true});
        const dueLetter=this.application.runOwner({op:'schedule_letter',expectedMailRevision:0,
          futureContent:{kind:'future',day:dateKey(due.getTime()),title:'FixtureDue',text:'FixtureArrival',sealed:true,taskId:''}});
        if (note.code!=='OK'||mark.code!=='OK'||dueLetter.code!=='OK') throw new Error('letter fixture failed');
      }
      testTime=fixtureDay.getTime();

"@)
  Set-Content -Encoding utf8 -LiteralPath $index -Value $source
}
& (Join-Path $testDir 'scripts/build.ps1') -Studio $Studio
if ($LASTEXITCODE -ne 0) { throw "Smoke build failed: $testDir" }
Assert-SceneTarget
$output = & $hdc -t $Target install (Join-Path $testDir 'entry/build/default/outputs/default/entry-default-unsigned.hap')
if (($output -join ' ') -notmatch 'install bundle successfully') { throw ($output -join ' ') }
try {
  $smokeArgs = @('--target', $Target, '--studio', $Studio, '--bundle', $bundle)
  $smokeArgs += @('--scenario', $Scenario)
  if ($Screenshots) { $smokeArgs += @('--screenshots', $Screenshots) }
  & python -X utf8 (Join-Path $PSScriptRoot 'emulator_smoke.py') @smokeArgs
  if ($LASTEXITCODE -ne 0) { throw 'Native UI assertions failed.' }
} finally {
  Assert-SceneTarget
  & $hdc -t $Target uninstall $bundle
  $resolved = (Resolve-Path -LiteralPath $testDir).Path
  if ((Split-Path -Parent $resolved) -eq $tempRoot.TrimEnd('\','/') -and (Split-Path -Leaf $resolved) -eq $testName) {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
