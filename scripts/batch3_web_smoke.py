"""Batch 3: isolated HTTPS device browsers, lost response, owner grants and real MCP subprocess."""
import json
import os
import socket
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from web_smoke import ROOT, START, cert_files, scan


def run(host, origin, directory, proc):
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        host_ctx=browser.new_context(viewport={'width':1440,'height':900})
        phone_ctx=browser.new_context(ignore_https_errors=True, viewport={'width':390,'height':844}, is_mobile=True,has_touch=True)
        desk=host_ctx.new_page(); phone=phone_ctx.new_page(); js_errors=[]
        for tab in (desk,phone):tab.on('pageerror',lambda e:js_errors.append(str(e)))
        desk.goto(host); expect(desk.locator('#devices-shortcut')).to_be_visible()
        scan(desk,phone,origin)
        paths='/ui/notebook-identity'; identity=host_ctx.request.get(host+paths).json()
        assert phone_ctx.request.get(origin+paths).json()==identity
        assert phone_ctx.request.get(origin+'/ui/devices').status==404
        assert phone_ctx.request.get(origin+'/ui/agents').status==404
        desk.locator('[data-room=life]').click(); phone.locator('[data-room=life]').click()
        seen={}
        def lost_after_commit(route):
            response=route.fetch()
            seen.update(id=route.request.headers['x-life-request-id'], entity=response.json()['entityId'])
            route.abort()
        phone.route('**/ui/v2/command',lost_after_commit,times=1)
        phone.locator('#message').fill('response lost after commit')
        phone.locator('#send').click()
        expect(phone.locator('#notice')).to_contain_text('消息已提交',timeout=11000)
        expect(phone.locator('#message')).to_have_value('')
        assert host_ctx.request.get(host+'/ui/receipt?id='+seen['id']).status==404
        assert phone_ctx.request.get(origin+'/ui/receipt?id='+seen['id']).json()['entityId']==seen['entity']
        for ctx,where in [(host_ctx,host),(phone_ctx,origin)]:
            notes=ctx.request.get(where+'/ui/v2/notebook').json()['notes']
            assert [n['id'] for n in notes if n['text']=='response lost after commit']==[seen['entity']]
        seen.clear()
        def lost_before_commit(route):
            seen['id']=route.request.headers['x-life-request-id']; route.abort()
        phone.route('**/ui/v2/command',lost_before_commit,times=1)
        phone.locator('#message').fill('one manual retry')
        phone.locator('#send').click()
        expect(phone.locator('#send-retry')).to_be_enabled(timeout=11000)
        expect(phone.locator('#message')).to_have_value('one manual retry')
        with phone.expect_request(lambda q:q.method=='POST' and q.url.endswith('/ui/v2/command')) as sent:
            phone.locator('#send-retry').click()
        assert sent.value.headers['x-life-request-id']==seen['id']
        expect(phone.locator('#message')).to_have_value('')
        desk.locator('#devices-shortcut').click()
        expect(desk.locator('#private-content')).to_contain_text(identity['id'][:8]); desk.get_by_role('button',name='撤销此设备').click()
        desk.get_by_role('button',name='确认撤销').click(); expect(desk.locator('#private-status')).to_contain_text('已撤销')
        phone.bring_to_front(); expect(phone.locator('#login-screen')).to_be_visible(timeout=11000)
        assert phone_ctx.request.get(origin+'/ui/v2/notebook').status==401
        assert any(n['text']=='one manual retry' for n in host_ctx.request.get(host+'/ui/v2/notebook').json()['notes'])
        desk.locator('#private-close').click()
        desk.locator('#life-settings-side').click(); desk.locator('.ls-nav [data-ls-nav=privacy]').click(); desk.locator('#private-agents-open').click()
        pane=desk.locator('#private-tools'); pane.get_by_text('新建 Agent 授权',exact=True).click()
        pane.get_by_label('Agent 名称').fill('Motion test agent')
        operations=['get_active_session','get_finished_session','search_memories','start_session','finish_session','read_events']
        for op in operations:pane.locator(f'input[value="{op}"]').check()
        for choice in ('life','u','session.finished'):pane.locator(f'input[value="{choice}"]').check()
        pane.get_by_role('button',name='确认创建授权').click()
        secret=pane.get_by_label('一次性显示的 Agent 凭据').input_value(); assert len(secret)==43
        uid=host_ctx.request.get(host+'/ui/agents').json()['grants'][0]['id']
        assert secret not in (Path(directory)/'desktop-notebook.json').read_text(encoding='utf8')
        assert host_ctx.request.post(host+'/agent/v1/call',headers={'Origin':host,'Authorization':f'Bearer {secret}'},
            data={'name':'get_active_session','arguments':{}}).status==403
        assert phone_ctx.request.post(origin+'/agent/v1/call',headers={'Authorization':f'Bearer {secret}'},
            data={'name':'get_active_session','arguments':{}}).status==403
        def mcp(token):
            env={**os.environ,'LIFE_AGENT_TOKEN':token}
            return subprocess.Popen(['node','desktop/life-mcp.mjs'],cwd=ROOT,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
        def rpc(child,method,params=None,notice=False):
            data={'jsonrpc':'2.0','method':method}
            if params is not None:data['params']=params
            if not notice:data['id']='batch3'
            child.stdin.write(json.dumps(data)+'\n');child.stdin.flush()
            return None if notice else json.loads(child.stdout.readline())['result']
        def ready(child):
            assert rpc(child,'initialize',{'protocolVersion':'2025-06-18','clientInfo':{'name':'life-smoke','version':'1'},'capabilities':{}})['protocolVersion']=='2025-06-18'
            rpc(child,'notifications/initialized',notice=True)
        def call(child,name,**args):return json.loads(rpc(child,'tools/call',{'name':name,'arguments':args})['content'][0]['text'])
        anon=mcp(''); child=mcp(secret)
        try:
            ready(anon); assert call(anon,'get_active_session')['code']=='FORBIDDEN'
            ready(child); tool_set={t['name'] for t in rpc(child,'tools/list')['tools']}
            assert 'read_events' in tool_set and 'execute_sql' not in tool_set and 'write_diary' not in tool_set
            assert call(child,'search_memories',roomId='daily',query='private')['code']=='FORBIDDEN'
            assert call(child,'search_memories',roomId='work',query='private')['code']=='FORBIDDEN'
            assert call(child,'search_memories',roomId='life',query='manual retry')['memories'][0]['text']=='one manual retry'
            assert call(child,'start_session',roomId='life',requestId='start',done=True)['code']=='INVALID_ARGUMENT'
            session=call(child,'start_session',roomId='life',requestId='start')['entityId']
            assert call(child,'get_active_session')['session']['id']==session
            first=call(child,'finish_session',sessionId=session,requestId='finish',text='checkpoint')
            assert call(child,'finish_session',sessionId=session,requestId='finish',text='checkpoint')['code']=='DUPLICATE_REQUEST'
            page=call(child,'read_events',limit=1)
            assert [(e['type'],e['entityId']) for e in page['events']]==[('session.finished',first['entityId'])]
            assert call(child,'read_events',afterEventId=page['cursor'])['events']==[]
            assert call(child,'get_finished_session',targetId=first['entityId'])['sessionRecord']['bookmark']=='checkpoint'
            assert any(t['id']==first['entityId'] for t in host_ctx.request.get(host+'/ui/v2/notebook').json()['traces'])
            # Reopen to refresh the audit snapshot, then revoke via the owner UI.
            desk.locator('#private-close').click();pane.locator('input[readonly]').wait_for(state='detached')
            desk.locator('#private-agents-open').click()
            pane.get_by_text('最近 40 条授权 / 操作审计',exact=True).click()
            expect(pane.get_by_text('Motion test agent · finish_session · OK',exact=True)).to_be_visible()
            pane.get_by_text('Motion test agent · '+uid[:8],exact=True).click();pane.get_by_role('button',name='撤销此授权').click()
            pane.get_by_role('button',name='确认撤销').click();expect(desk.locator('#private-status')).to_contain_text('已撤销')
            assert call(child,'read_events')['code']=='FORBIDDEN'
            audit=host_ctx.request.get(host+'/ui/agents').json()['audit']
            assert any(a['actorId']==uid and a['entityId']==first['entityId'] for a in audit)
            assert 'checkpoint' not in json.dumps(audit) and secret not in json.dumps(audit)
        finally:
            for process in (child,anon):process.stdin.close();process.wait(timeout=10)
        assert not js_errors, js_errors
        browser.close()
        print('PASS: real QR confirmation, shared IDs, lost response and same-key retry, device revoke, real stdio MCP/tools grant/event/audit/revoke',flush=True)


if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='life-batch3-') as path:
        cert_files(Path(path))
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        env={**os.environ,'LIFE_SMOKE':path,'LIFE_SMOKE_PORT':str(port)}
        proc=subprocess.Popen(['node','--input-type=module','-e',START.replace("desktopServer.listen(0,", "desktopServer.listen(4318,")],cwd=ROOT,env=env,
                              text=True,encoding='utf8',stdout=subprocess.PIPE)
        try:
            address=json.loads(proc.stdout.readline())
            run(address['desktop'], address['origin'], path, proc)
        finally:
            proc.terminate();proc.wait(timeout=10)
