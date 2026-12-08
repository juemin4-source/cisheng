"""Real HTTPS transport, using only a temporary journal and generated TLS certificate.
The QR is decoded from the host UI, and the native protocol uses a verified TLS
connection with the test certificate as its explicit trust root (no global change).
"""
import json
import os
import socket
import ssl
import subprocess
import tempfile
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import cv2
import numpy as np
from playwright.sync_api import expect, sync_playwright
from web_smoke import ROOT, START, cert_files


def verify(host, origin, directory, tls):
    def native(path, body=None, headers=None):
        request_headers = dict(headers or {})
        if body is not None:
            request_headers['Content-Type'] = 'application/json'
        req = Request(origin + '/native/v1/' + path, headers=request_headers,
                      data=None if body is None else json.dumps(body).encode('utf-8'))
        try:
            result = urlopen(req, context=tls, timeout=5)
        except HTTPError as error:
            result = error
        with result:
            raw = result.read()
            return result.code, json.loads(raw) if raw else None

    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        desk=browser.new_page(viewport={'width':1320,'height':860})
        desk.goto(host)
        desk.locator('#connect-phone').click()
        desk.locator('#pair-harmony').click()
        expect(desk.locator('#pair-harmony')).to_have_attribute('aria-pressed','true')
        qr=desk.locator('#pair-qr')
        expect(qr).to_be_visible()
        expect(desk.locator('#pair-qr-frame')).to_be_visible()
        expect(desk.locator('#pair-status')).to_contain_text('等待手机确认')
        pixels=cv2.imdecode(np.frombuffer(qr.screenshot(),dtype=np.uint8),cv2.IMREAD_GRAYSCALE)
        decoded,_,_=cv2.QRCodeDetector().detectAndDecode(pixels)
        assert decoded.startswith(origin+'/#life-harmony='), decoded
        book, code=decoded.split('=')[1].split('.')
        identity=desk.request.get(host+'/ui/notebook-identity').json()
        assert identity['id']==book
        expect(desk.locator('#pair-book-id')).to_have_text(book[:8])
        redeem={'code': code,'notebookId':book}
        status, paired=native('pair',redeem)
        assert status==200 and paired['notebook']==identity
        assert native('pair',redeem)[0]==401
        headers={'Authorization':'LifeHarmony '+paired['token'],'X-Life-Notebook':book}
        assert desk.request.get(host+'/native/v1/chat',headers=headers).status==403
        assert native('chat',headers=headers)[0]==200
        expect(desk.locator('#pair-status')).to_contain_text('已连接')
        expect(desk.locator('#pair-qr-frame')).to_be_hidden()
        expect(desk.locator('#pair-renew')).to_have_text('连接另一台设备')
        desk.locator('#pair-close').click()
        desk.locator('[data-room=life]').click()
        desk.locator('#message').fill('created on desktop')
        desk.locator('#send').click()
        expect(desk.locator('#message')).to_have_value('')
        facts=lambda:desk.request.get(host+'/ui/v2/notebook').json()['notes']
        desktop_row=next(n for n in facts() if n['text']=='created on desktop')
        assert native('chat?room=life',headers=headers)[1]['lines'][-1]['id']==desktop_row['id']
        request_id=str(uuid.uuid4())
        send_headers={**headers,'X-Life-Request-Id':request_id}
        intent={'op':'reply_message','roomId':'life','targetId':desktop_row['id'],'text':'reply from Harmony transport'}
        # Drop the application response; recover by ID, then retry the same operation.
        native('command',intent,send_headers)
        receipt_status, receipt=native('receipt?id='+request_id,headers=headers)
        assert receipt_status==200
        assert native('command',intent,send_headers)==(200,receipt)
        expect(desk.get_by_label('记录列表').get_by_text('reply from Harmony transport',exact=True)).to_be_visible(timeout=10000)
        same=[n for n in facts() if n['text']==intent['text']]
        assert [n['id'] for n in same]==[receipt['entityId']] and same[0]['replyTo']==desktop_row['id']
        desk.locator('#devices-shortcut').click()
        expect(desk.locator('#private-title')).to_have_text('管理设备')
        expect(desk.locator('#private-content')).to_contain_text('鸿蒙应用')
        desk.get_by_role('button',name='撤销此设备').click()
        desk.get_by_role('button',name='确认撤销').click()
        expect(desk.locator('#private-status')).to_contain_text('已撤销')
        assert native('chat?room=life',headers=headers)[0]==401
        assert native('command',intent,send_headers)[0]==401
        assert any(n['id']==receipt['entityId'] for n in facts())
        assert paired['token'] not in (directory/'paired-browsers.json').read_text(encoding='utf8')
        # The narrow host window still has an accessible connection dialog; use stubbed
        # responses only for the presentation of expiry and service failure.
        narrow=browser.new_page(viewport={'width':320,'height':570})
        narrow.goto(host)
        def simulate_expiry(route):
            if route.request.method=='GET': route.fulfill(json={'state':'expired'})
            else: route.continue_()
        narrow.route('**/ui/pairing*',simulate_expiry)
        narrow.locator('#connect-phone').click()
        expect(narrow.locator('#pair-status')).to_contain_text('二维码已失效')
        expect(narrow.locator('#pair-qr')).to_be_hidden()
        assert narrow.locator('#pair-dialog').evaluate('el => el.scrollWidth <= el.clientWidth')
        narrow.unroute('**/ui/pairing*',simulate_expiry)
        narrow.route('**/ui/pairing*',lambda route: route.abort())
        narrow.locator('#pair-renew').click()
        expect(narrow.locator('#pair-status')).to_contain_text('暂时无法生成')
        expect(narrow.locator('#pair-renew')).to_be_focused()
        narrow.keyboard.press('Escape')
        expect(narrow.locator('#pair-dialog')).to_be_hidden()
        browser.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='life-harmony-transport-') as tmp:
        directory=Path(tmp)
        cert_files(directory)
        tls=ssl.create_default_context(cafile=str(directory/'smoke-cert.pem'))
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        proc=subprocess.Popen(['node','--input-type=module','-e',START],cwd=ROOT,
                              env={**os.environ,'LIFE_SMOKE':tmp,'LIFE_SMOKE_PORT':str(port)},
                              stdout=subprocess.PIPE,text=True,encoding='utf8')
        try:
            endpoints=json.loads(proc.stdout.readline())
            verify(endpoints['desktop'],endpoints['origin'],directory,tls)
            print('PASS: host QR, verified HTTPS native transport, both directions same fact IDs, receipt replay, browser revoke')
        finally:
            proc.terminate(); proc.wait(timeout=10)
