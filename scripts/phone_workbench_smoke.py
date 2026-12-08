import argparse, os, subprocess, socket, tempfile, uuid, json, re, time
from pathlib import Path
from shutil import copytree, copy2
ROOT=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser(description='Live browser/ArkTS TLS smoke, isolated bundle and data; scanner result substituted.')
parser.add_argument('--target',required=True,help='HDC emulator address (TCP only)')
parser.add_argument('--studio',default=os.environ.get('DEVECO_STUDIO_HOME','G:/Huawei/DevEco Studio'))
parser.add_argument('--screenshots',type=Path)
parser.add_argument('--attachments-only',action='store_true',help='Stop after verifying the attachment flow and revocation')
args=parser.parse_args()
if not re.fullmatch(r'127\.0\.0\.1:\d+',args.target): parser.error('only a loopback emulator is accepted')
VIS=args.screenshots.resolve() if args.screenshots else None
if VIS: VIS.mkdir(parents=True,exist_ok=True)
START = """
import {createPhoneWorkbench} from './desktop/phone-workbench.mjs';
const svc=createPhoneWorkbench({address:'127.0.0.1',loopbackTest:true,lanPort:Number(process.env.LIFE_SMOKE_PORT),
  webPort:Number(process.env.LIFE_SMOKE_WEB_PORT),directory:process.env.LIFE_SMOKE_TRUST_DIR});
import {desktopTls} from './desktop/phone-tls.mjs';
console.log(JSON.stringify({...await svc.start(),incorrect:desktopTls('127.0.0.1').certificate}));
"""
from playwright.sync_api import sync_playwright, expect
from PIL import Image
from io import BytesIO
from base64 import b64encode
import zxingcpp
HDC=str(Path(args.studio)/'sdk/default/openharmony/toolchains/hdc.exe'); TARGET=args.target
def hdc(*args):return subprocess.check_output([HDC,'-t',TARGET,*args],encoding='utf-8',errors='replace',timeout=25)
with tempfile.TemporaryDirectory(prefix='life-phone-main-ui-') as d:
    temp=Path(d).resolve(); assert temp.parent==Path(tempfile.gettempdir()).resolve()
    repo=temp/'app';repo.mkdir(); (repo/'entry').mkdir(); (repo/'scripts').mkdir()
    bundle='com.thislife.journal.smoke'+str(uuid.uuid4().int)[:12]
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        with socket.socket() as web_sock:
            web_sock.bind(('127.0.0.1',0)); web_port=web_sock.getsockname()[1]
    def broker():
        return subprocess.Popen(['node','--input-type=module','-e',START],cwd=ROOT,env={**os.environ,
            'LIFE_SMOKE_PORT':str(port),'LIFE_SMOKE_WEB_PORT':str(web_port),'LIFE_SMOKE_TRUST_DIR':str(temp/'trust')},
            stdout=subprocess.PIPE,text=True,encoding='utf-8')
    proc=broker()
    installed=False; forwarded=False
    try:
        endpoints=json.loads(proc.stdout.readline()); host=endpoints['browser']
        out=hdc('rport',f'tcp:{port}',f'tcp:{port}'); print('reverse:',out.strip(),flush=True); assert 'result:OK' in out
        forwarded=True
        with sync_playwright() as p:
            browser=p.chromium.launch(channel='chrome',headless=True)
            context=browser.new_context(viewport={'width':1320,'height':860}); desk=context.new_page(); desk.goto(host)
            errors=[]; desk.on('pageerror', lambda err: (errors.append(str(err)),print('page error:',str(err),flush=True)))
            def log_result(res):
                if res.url.endswith(('/ui/v2/command','/ui/v2/history/command','/ui/v2/future/scenario')):
                    body=res.json(); print('web',res.request.post_data, '=>', res.status, body.get('code'), body.get('entityId'),flush=True)
            desk.on('response', log_result)
            desk.locator('#pair-start').click(); expect(desk.locator('#qr')).to_be_visible()
            def web_shot(which,name):
                if VIS: desk.locator(which).screenshot(path=str(VIS/name))
            decoded=zxingcpp.read_barcode(Image.open(BytesIO(desk.locator('#qr').screenshot())),formats=zxingcpp.BarcodeFormat.QRCode)
            link=decoded.text if decoded else ''
            assert link.startswith('thislife-lan:2:127.0.0.1:'+str(port)+':'),f'QR decode failed: {len(link)}'
            web_shot('#pair','desktop-pair.png')
            desk.set_viewport_size({'width':390,'height':844})
            assert desk.evaluate('document.documentElement.scrollWidth <= innerWidth')
            web_shot('#pair','narrow-pair.png')
            desk.set_viewport_size({'width':1320,'height':860})
            for name in ('AppScope','hvigor'):
                copytree(ROOT/name,repo/name)
            for name in ('build-profile.json5','hvigorfile.ts','oh-package.json5'):
                copy2(ROOT/name,repo/name);copy2(ROOT/'entry'/name,repo/'entry'/name)
            copytree(ROOT/'entry'/'src',repo/'entry'/'src');copy2(ROOT/'scripts'/'build.ps1',repo/'scripts'/'build.ps1')
            f=repo/'AppScope'/'app.json5'; text=f.read_text(encoding='utf-8-sig').replace('com.thislife.journal',bundle);f.write_text(text,encoding='utf-8')
            f=repo/'build-profile.json5';text=f.read_text(encoding='utf-8-sig');text=re.sub(r'^\s*"signingConfig"\s*:\s*"[^"]+",?\s*$', '',text,flags=re.M);text=re.sub(r'"signingConfigs"\s*:\s*\[.*?\](?=\s*[,}])','"signingConfigs": []',text,flags=re.S);f.write_text(text,encoding='utf-8')
            f=repo/'entry/src/main/ets/model/PhoneLan.ts';text=f.read_text(encoding='utf-8-sig');text=text.replace("ip[0]===10 ||", "m[1]==='127.0.0.1' || ip[0]===10 ||");f.write_text(text,encoding='utf-8')
            # Simulated result from camera only. Exercise parsing, hostname and TLS verification with RCP.
            f=repo/'entry/src/main/ets/components/PhoneWorkbench.ets';text=f.read_text(encoding='utf-8-sig');a=text.index("    if(!canIUse(");b=text.index('      if(!this.alive)return;',a)
            wrong=link.rsplit(':',1)[0]+':'+endpoints['incorrect']
            text=text[:a]+"    this.busy=true; this.notice='';\n    try {\n      const raw: string = (this.smokeScan++ === 0 ? "+json.dumps(wrong)+' : '+json.dumps(link)+');\n'+text[b:];
            text=text.replace('  private alive:', '  private smokeScan: number=0;\n  private alive:');text=text.replace('parsePhoneLanOffer(result.originalValue)','parsePhoneLanOffer(raw)');f.write_text(text,encoding='utf-8')
            # Substitute only the OS chooser's output; still run real chat import, persistence, and RCP transfer.
            f=repo/'entry/src/main/ets/components/Chat.ets';text=f.read_text(encoding='utf-8')
            text="import { fileIo as smokeFs } from '@kit.CoreFileKit';\nimport { util as smokeUtil } from '@kit.ArkTS';\n"+text
            def fixture_image(size):
                stream=BytesIO()
                img=Image.new('RGB',size,(196,217,184))
                img.paste((69,105,78),(size[0]//4,size[1]//4,3*size[0]//4,3*size[1]//4))
                img.save(stream,format='PNG')
                return stream.getvalue()
            photo_bytes=fixture_image((96,216)); landscape_bytes=fixture_image((216,108))
            photo_fixture=json.dumps(b64encode(photo_bytes).decode())
            landscape_fixture=json.dumps(b64encode(landscape_bytes).decode())
            text=text.replace('try { return await pickChatPhotos(); } finally { this.endPicker(); }', """try {
              const path=this.context().filesDir+'/lan-smoke.png';
              const bytes=new smokeUtil.Base64Helper().decodeSync(this.roomId==='files'?"""+landscape_fixture+""":"""+photo_fixture+""");
              const f=smokeFs.openSync(path,smokeFs.OpenMode.CREATE|smokeFs.OpenMode.WRITE_ONLY|smokeFs.OpenMode.TRUNC);
              try { smokeFs.writeSync(f.fd,bytes.buffer); } finally { smokeFs.closeSync(f); }
              return ['file://'+path];
            } finally { this.endPicker(); }""")
            text=text.replace('try { return await pickChatDocuments(ctx); } finally { this.endPicker(); }', """try {
              await new Promise<void>(resolve=>{setTimeout(resolve,3100);});
              const path=ctx.filesDir+'/lan-smoke.txt';
              const f=smokeFs.openSync(path,smokeFs.OpenMode.CREATE|smokeFs.OpenMode.WRITE_ONLY|smokeFs.OpenMode.TRUNC);
              try { smokeFs.writeSync(f.fd,'phone attachment round trip'); } finally { smokeFs.closeSync(f); }
              return ['file://'+path];
            } finally { this.endPicker(); }""")
            f.write_text(text,encoding='utf-8')
            # Keep the one-time QR alive while compiling the isolated fixture (server enforces normal two-minute expiration).
            desk.locator('#pair-notice').wait_for()
            with (ROOT/'.local/phone-native-roundtrip-build.log').open('wb') as log:
                subprocess.run(['powershell','-ExecutionPolicy','Bypass','-File',str(repo/'scripts/build.ps1')],stdout=log,stderr=subprocess.STDOUT,check=True,timeout=95)
            out=hdc('install',str(repo/'entry/build/default/outputs/default/entry-default-unsigned.hap'));assert 'install bundle successfully' in out,out;installed=True
            def nodes():
                remote='/data/local/tmp/this_life_phone_roundtrip.json'; local=temp/'tree.json'
                hdc('shell','uitest','dumpLayout','-p',remote);hdc('file','recv',remote,str(local))
                def walk(n):
                    yield n['attributes']
                    for c in n['children']:yield from walk(c)
                return list(walk(json.loads(local.read_text('utf-8'))))
            def find(value, typ=None):
                for i in range(7):
                    rows=nodes();match=next((a for a in rows if value in (a.get('text'),a.get('id'),a.get('description')) and (not typ or a.get('type')==typ) and a.get('visible')=='true'),None)
                    if match:return match
                    time.sleep(.65)
                raise AssertionError((value,[(a.get('id'),a.get('text')) for a in rows if a.get('visible')=='true' and (a.get('text') or a.get('id'))]))
            def shot(name):
                if not VIS:return
                remote='/data/local/tmp/this_life_phone_roundtrip.jpeg'
                assert 'success' in hdc('shell','snapshot_display','-f',remote).lower()
                hdc('file','recv',remote,str(VIS/(name+'.jpeg')))
            def center(row):
                x,y,xx,yy=map(int,re.findall(r'\d+',row['bounds']));return str((x+xx)//2),str((y+yy)//2)
            def tap(value):
                hdc('shell','uitest','uiInput','click',*center(find(value)));time.sleep(.3)
            def back():
                hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.45)
            def no_connection_banner():
                assert not any(a.get('visible')=='true' and a.get('id') in ('phone-lan-connected','phone-lan-end') for a in nodes())
            def open_connection():
                # At the chat root the connection row may be above the remembered scroll position.
                x1,y1,x2,y2=map(int,re.findall(r'\d+',find('life-page-scroll')['bounds'])); x=str((x1+x2)//2)
                hdc('shell','uitest','uiInput','swipe',x,str(y1+25),x,str(y2-25));time.sleep(.35)
                tap('shared-notebook-entry')
            def start():
                assert 'successfully' in hdc('shell','aa','start','-a','EntryAbility','-b',bundle);time.sleep(.45)
            start();tap('生活');row=find('','TextArea')
            hdc('shell','uitest','uiInput','inputText',*center(row),'phone wrote first');time.sleep(.35)
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            tap('发送');find('phone wrote first','Text')
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            tap('shared-notebook-entry');find('手帐留在手机');shot('native-pair')
            tap('phone-lan-scan');find('核对电脑连接');tap('phone-lan-confirm');find('phone-lan-scan')
            expect(desk.locator('#pair-notice')).to_contain_text('等待手机确认')
            tap('phone-lan-scan');find('核对电脑连接');shot('native-confirm');tap('phone-lan-confirm');find('生活');no_connection_banner()
            open_connection();find('phone-lan-connected');find('phone-lan-end');shot('native-connected');back();find('生活')
            tap('main-tab-drawers');tap('写下梦想');no_connection_banner()
            for field, text in [('work-title','dream-draft-title'),('work-note','dream-draft-why')]:
                hdc('shell','uitest','uiInput','inputText',*center(find(field)),text);time.sleep(.4);back()
            tap('dream-explore-from-writing');find('dream-atlas-search');no_connection_banner()
            back();assert find('work-title')['text']=='dream-draft-title';assert find('work-note')['text']=='dream-draft-why'
            tap('取消');tap('main-tab-chat');find('生活')
            expect(desk).to_have_url(re.compile(r'/app$'),timeout=11000)
            expect(desk.locator('#shell')).to_be_visible()
            expect(desk.locator('#open-inbox')).to_be_hidden()
            expect(desk.locator('[data-room=daily]')).to_have_count(0)
            assert desk.request.get(host+'/ui/v2/mail').status == 403
            desk.locator('[data-room=life]').click(); messages=desk.locator('#messages')
            expect(messages).to_contain_text('phone wrote first')
            print('Native rejected the wrong certificate; on confirmation the phone returned home and the desktop opened the official web app.',flush=True)
            tap('生活');row=find('','TextArea')
            hdc('shell','uitest','uiInput','inputText',*center(row),'phone wrote while connected');time.sleep(.35)
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            tap('发送');find('phone wrote while connected','Text');no_connection_banner()
            expect(messages).to_contain_text('phone wrote while connected',timeout=11000)
            desk.locator('#message').fill('desktop wrote to phone');desk.locator('#send').click()
            expect(messages).to_contain_text('desktop wrote to phone',timeout=12000)
            menu=desk.locator('#chat').get_by_role('button',name='消息操作：desktop wrote to phone');menu.click()
            desk.locator('#chat-dialog').get_by_role('button',name='引用回复').click()
            desk.locator('#message').fill('desktop quoted from phone');desk.locator('#send').click()
            expect(messages).to_contain_text('desktop quoted from phone',timeout=12000)
            expect(messages.get_by_role('button',name='引用 · desktop wrote to phone',exact=True)).to_be_visible()
            find('desktop wrote to phone','Text');find('desktop quoted from phone','Text');shot('native-local-chat')
            tap('chat-tools-toggle');tap('chat-customize');find('自定义快捷工具');tap('计时');tap('保存快捷工具');find('chat-tools-toggle')
            tap('chat-tools-toggle');tap('chat-file')
            expect(desk.locator('#connection')).to_contain_text('手机离线',timeout=6000)
            assert desk.request.get(host+'/ui/v2/notebook').status==200
            expect(desk.locator('#phone-picking-dialog')).to_be_hidden(timeout=10000)
            find('附件 · lan-smoke.txt');no_connection_banner()
            file_link=messages.get_by_role('link',name=re.compile('lan-smoke.txt'))
            expect(file_link).to_be_visible(timeout=9000)
            assert desk.request.get(host+'/ui/v2/phone-attachment?id=not-shared').status==404
            with desk.expect_download(timeout=10000) as dl: file_link.click()
            assert dl.value.suggested_filename=='lan-smoke.txt'
            assert dl.value.path().read_bytes()==b'phone attachment round trip'
            def check_thumbnail(ratio):
                for _ in range(8):
                    row=find('chat-photo-thumbnail')
                    left,top,right,bottom=map(int,re.findall(r'\d+',row['bounds']))
                    if bottom>top and abs((right-left)/(bottom-top)-ratio)<.05:return row
                    time.sleep(.22)
                raise AssertionError(('thumbnail aspect ratio',ratio,row))
            with desk.expect_response(lambda r: '/ui/v2/phone-attachment?id=' in r.url and r.ok,timeout=14000) as response:
                tap('chat-tools-toggle');tap('chat-photo');tap('chat-album-picker')
                thumb=check_thumbnail(96/216)
            assert not any(a.get('visible')=='true' and a.get('text')=='照片' for a in nodes())
            tap('chat-photo-thumbnail');find('chat-photo-preview');find('chat-photo-full-image');shot('native-photo-full')
            tap('chat-photo-close');assert not any(a.get('id')=='chat-photo-preview' and a.get('visible')=='true' for a in nodes())
            assert find('chat-photo-thumbnail')['bounds']==thumb['bounds']
            hdc('shell','uitest','uiInput','longClick',*center(thumb));find('另存附件');find('收藏')
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            tap('chat-tools-toggle');find('chat-customize');find('chat-photo-thumbnail');shot('native-photo-tools')
            hdc('shell','uitest','uiInput','keyEvent','Back');find('chat-photo-thumbnail')
            assert response.value.body()==photo_bytes
            inline=messages.get_by_role('img',name='照片.png')
            expect(inline).to_be_visible(timeout=9000)
            assert inline.evaluate('img=>img.complete && img.naturalWidth===96')
            expect(messages.get_by_role('img',name='照片.png')).to_have_count(1)
            expect(desk.locator('#phone-attachment-dialog')).to_have_count(0)
            inline.click()
            preview=desk.locator('#phone-photo-preview')
            expect(preview.get_by_role('img',name='照片.png')).to_be_visible()
            preview.get_by_role('button',name='关闭').click()
            desk.locator('#back-to-chats').click()
            expect(desk.locator('[data-room=life]')).to_contain_text('[图片]')
            desk.locator('[data-room=files]').click()
            expect(messages.get_by_role('img',name='照片.png')).to_have_count(0)
            expect(desk.locator('#composer')).to_be_hidden()
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            x1,y1,x2,y2=map(int,re.findall(r'\d+',find('life-page-scroll')['bounds']))
            x=str((x1+x2)//2);span=y2-y1
            hdc('shell','uitest','uiInput','swipe',x,str(y1+int(span*.85)),x,str(y1+int(span*.18)));time.sleep(.4)
            tap('文件助手');tap('chat-tools-toggle');tap('chat-customize');find('输入栏快捷入口')
            hdc('shell','uitest','uiInput','keyEvent','Back');time.sleep(.3)
            tap('chat-tools-toggle');tap('chat-photo');tap('chat-album-picker');check_thumbnail(2)
            tap('chat-photo-thumbnail');find('chat-photo-full-image');hdc('shell','uitest','uiInput','keyEvent','Back');find('chat-photo-thumbnail')
            expect(messages.get_by_role('img',name='照片.png')).to_be_visible(timeout=12000)
            assert messages.get_by_role('img',name='照片.png').evaluate('img=>img.complete && img.naturalWidth===216')
            desk.locator('#back-to-chats').click();desk.locator('[data-room=life]').click()
            expect(messages.get_by_role('img',name='照片.png')).to_have_count(1)
            if args.attachments_only:
                items=desk.request.get(host+'/ui/v2/phone-attachments').json()['items']
                media_url=host+'/ui/v2/phone-attachment?id='+items[0]['id']
                hdc('shell','uitest','uiInput','keyEvent','Home')
                expect(desk.locator('#connection')).to_contain_text('手机离线',timeout=14000)
                assert desk.url==host+'/app'
                assert desk.request.get(media_url).status==200
                expect(messages.get_by_role('img',name='照片.png')).to_be_visible()
                desk.locator('#message').fill('desktop wrote while phone was asleep');desk.locator('#send').click()
                expect(messages).to_contain_text('已存电脑 · 待同步',timeout=9000)
                proc.terminate();proc.wait(timeout=10);proc=broker()
                assert json.loads(proc.stdout.readline())['certificate']==endpoints['certificate']
                hdc('shell','aa','force-stop',bundle)
                desk.close();desk=context.new_page();desk.goto(host)
                expect(desk).to_have_url(re.compile(r'/app$'),timeout=14000)
                desk.locator('[data-room=life]').click();messages=desk.locator('#messages')
                expect(messages).to_contain_text('desktop wrote while phone was asleep')
                expect(messages).to_contain_text('已存电脑 · 待同步')
                assert desk.request.get(media_url).status==200
                start();find('生活');no_connection_banner();tap('生活');find('desktop wrote while phone was asleep','Text')
                expect(messages.locator('[id^=outbox-]')).to_have_count(0,timeout=14000)
                expect(messages.get_by_text('desktop wrote while phone was asleep',exact=True)).to_have_count(1)
                assert desk.request.get(media_url).status==200
                back();open_connection();find('phone-lan-connected');tap('phone-lan-end');expect(desk).to_have_url(re.compile(r'/$'),timeout=12000)
                assert desk.request.get(media_url).status==401
                assert not (temp/'trust'/'replica-127.0.0.1.json').exists()
                assert not errors,errors
                print('PASS: offline chat and original images, queued writing survived browser/broker restart, exact-once sync to native journal, explicit revocation removed cache.',flush=True)
                raise SystemExit(0)
            print('Native chooser pause and original-byte attachment delivery passed.',flush=True)
            web_shot('#chat','desktop-chat.png')
            desk.set_viewport_size({'width':390,'height':844});assert desk.evaluate('document.documentElement.scrollWidth <= innerWidth')
            web_shot('#chat','narrow-chat.png');desk.set_viewport_size({'width':1320,'height':860})
            dialog=desk.locator('#chat-dialog')
            desk.locator('#chat-tool-button').click()
            expect(dialog.get_by_role('button',name='生活观察',exact=False)).to_be_visible()
            expect(dialog.get_by_role('button',name='未来信',exact=False)).to_have_count(0)
            expect(dialog.get_by_role('button',name='文件',exact=False)).to_have_count(0)
            dialog.locator('.chat-dialog-close').click()
            desk.locator('#chat-settings-button').click()
            dialog.get_by_role('button',name='聊天行为与授权',exact=True).click()
            expect(dialog.get_by_label('允许留作日记素材')).to_have_count(0)
            dialog.get_by_label('计时预设名称').fill('Desktop timer preset')
            dialog.get_by_role('button',name='保存',exact=True).click()
            expect(dialog).to_be_hidden()
            preset=[x for x in desk.request.get(host+'/ui/v2/notebook').json()['chat']['settings'] if x['roomId']=='life'][0]
            assert preset['timerTitle']=='Desktop timer preset'
            desk.locator('[data-page=drawers]').click(); want=desk.locator('#want-do')
            expect(want.get_by_role('heading',name='想做',exact=True)).to_be_visible()
            want.get_by_role('button',name='以后再说').click()
            want.get_by_role('button',name='＋ 新建抽屉').click()
            title=want.get_by_label('给抽屉起个名字');title.fill('Desktop drawer');expect(title).to_have_value('Desktop drawer')
            with desk.expect_response(lambda r: r.url.endswith('/ui/v2/command') and 'save_want_drawer' in (r.request.post_data or ''),timeout=8000):
                want.get_by_role('button',name='保存',exact=True).click()
            expect(want.get_by_role('heading',name='Desktop drawer')).to_be_visible();web_shot('#want-do','desktop-want.png')
            want.get_by_role('button',name='＋ 添加').click()
            want.get_by_label('想做什么？').fill('Desktop task')
            want.get_by_role('button',name='保存',exact=True).click()
            expect(want.get_by_role('heading',name='Desktop task')).to_be_visible()
            want.get_by_role('button',name='开始计时',exact=True).click()
            expect(want.get_by_text('计时中',exact=True)).to_be_visible()
            time.sleep(1.2)
            want.get_by_role('button',name='收工',exact=True).click()
            want.get_by_label('留下断点（选填）').fill('Desktop bookmark')
            want.get_by_role('button',name='保存时迹').click()
            expect(want.get_by_text('Desktop bookmark')).to_be_visible()
            desk.locator('[data-page=remaining]').click(); future=desk.locator('#future-module')
            future.get_by_role('button',name=re.compile('读完的书')).click()
            future.get_by_role('button',name='回答这个问题').click()
            future.get_by_label('从现在起观察几年').fill('5')
            future.get_by_role('button',name='下一步').click()
            future.get_by_label('每个周期记录多少（本）').fill('20')
            future.get_by_role('button',name='检查并确认').click()
            expect(future).to_contain_text('约 100 本')
            future.get_by_role('button',name='确认保存新回答').click()
            expect(future).to_contain_text('今天的推算');web_shot('#future-module','desktop-future.png')
            desk.locator('[data-page=home]').click();desk.locator('#open-history').click()
            expect(desk.locator('#history-workbench')).to_be_visible()
            expect(desk.locator('.history-timeline')).to_contain_text('desktop wrote to phone')
            back();open_connection();find('phone-lan-connected');tap('phone-lan-end');expect(desk).to_have_url(re.compile(r'/$'),timeout=12000)
            expect(desk.locator('#pair-start')).to_be_visible()
            assert desk.request.get(host+'/ui/v2/notebook').status==401
            hdc('shell','aa','force-stop',bundle);start();tap('生活');find('desktop wrote to phone');find('desktop quoted from phone')
            assert not errors,errors
            print('PASS: browser and a working phone simultaneously, bidirectional messages and quotes, drawer + task + timer, Future save, History, phone revocation, durable chat; scanner result substituted.',flush=True)
    finally:
        if installed: hdc('uninstall',bundle)
        if forwarded: print(hdc('fport','rm',f'tcp:{port}',f'tcp:{port}').strip(),flush=True)
        proc.terminate();proc.wait(timeout=10)

