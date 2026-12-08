import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..',import.meta.url));
const web = join(root,'desktop','web');
const assets = join(root,'entry','src','main','resources','base','media');
const tools = join(root,'scripts','static-life');
const [esbuildArg, outputArg, theme = 'life-v02'] = process.argv.slice(2);
if (!['life-v02','pixel'].includes(theme)) throw new Error(`Unsupported preview theme: ${theme}`);
const review = theme === 'life-v02';
const output = outputArg ?? join(root,'docs','design',review?'THIS_LIFE_static_interactive.html':'THIS_LIFE_static_legacy.html');
const read = file => readFileSync(file,'utf8').replaceAll('\r\n','\n');
const aliases = ['crypto','fs','path'];
const png = path => `data:image/png;base64,${readFileSync(path).toString('base64')}`;
const files = Object.fromEntries([[assets,'media'],[join(web,'mail'),'mail']].flatMap(([disk,webPath])=>
  readdirSync(disk).filter(x=>/^[a-z0-9_]+\.png$/i.test(x)).sort().map(name=>[`/${webPath}/${name}`,png(join(disk,name))])));
const json = v => JSON.stringify(v).replaceAll('<','\\u003c');
const normalPath = p => p.replaceAll('\\','/');
const importDemo = names => `import { ${names} } from ${JSON.stringify(normalPath(join(tools,'demo.mjs')))};\n`;
function replace(source, expression, value) {
  if (typeof expression==='string'?!source.includes(expression):!expression.test(source)) {
    throw new Error(`Preview adaptation did not match the current UI: ${expression}`);
  }
  return source.replace(expression,value);
}
function adapt(name, source) {
  switch (name) {
    case 'app.js':
      source = importDemo('demoAsset, demoRequest, installDemoFilePicker') + source;
      source = replace(source,/async function request\(url, options\) \{[\s\S]*?\n\}(?=\nconst post)/,'const request = demoRequest;');
      source = replace(source,'let pairCode = takePairCode();','let pairCode = "";');
      source = replace(source,/window\.addEventListener\('hashchange', \(\) => \{\s*const code = takePairCode\(\);[\s\S]*?else void refresh\(\);/,'installDemoFilePicker();\nvoid refresh();');
      source = replace(source,"shared ? '已连接手帐' : '已连接本机'","'演示中 · 不保存'");
      source = replace(source,"shared ? '私有网页' : '网页版'","'交互稿'");
      source = replace(source,"shared ? '同一本手帐 · 多端共用' : '本机试用 · 不跨设备'","'示例内容 · 刷新还原'");
      source = replace(source,"  const themeKey = 'thislife.theme';",'');
      source = replace(source,'    if (persist) { try { localStorage.setItem(themeKey, t); } catch {} }','');
      // These offline comparisons only build the v02/pixel themes.
      source = replace(source,/^  if \(isCurrentDesign\(\)\) \{[\s\S]*?\n(?=  document\.querySelector\('\.theme-switcher'\))/m,`  applyTheme(${JSON.stringify(theme)}, false);\n`);
      source = replace(source,'const path=\'/ui/v2/mail/image?id=\'+encodeURIComponent(config.backgroundAsset);',"const path=demoAsset('/ui/v2/mail/image?id='+encodeURIComponent(config.backgroundAsset));");
      source = replace(source,'image.src=`/ui/v2/mail/image?id=${encodeURIComponent(item.ref)}`','image.src=demoAsset(`/ui/v2/mail/image?id=${encodeURIComponent(item.ref)}`)');
      return replace(source,'$(\'hero-art\').src = `/media/${art}.png`',"$('hero-art').src = demoAsset(`/media/${art}.png`)");
    case 'workspace.js':
      return importDemo('demoAsset') + replace(source,'name => `/media/${name}.png`','name => demoAsset(`/media/${name}.png`)');
    case 'want-do.js':
      return importDemo('demoAsset') + replace(source,"art('/media/decor_drawer_header_desktop.png')","art(demoAsset('/media/decor_drawer_header_desktop.png'))");
    case 'history.js':
      return importDemo('demoAsset') + replace(source,'image.src=`/ui/v2/history/image?${new URLSearchParams({id:e.id,index})}`','image.src=demoAsset(`/ui/v2/history/image?${new URLSearchParams({id:e.id,index})}`)');
    case 'mailbox-common.js':
      source = replace(source,'i.src=`/mail/${name}.png`','i.src=demoAsset(`/mail/${name}.png`)');
      return importDemo('demoAsset') + replace(source,'img.src=`/ui/v2/mail/image?id=${encodeURIComponent(id)}`','img.src=demoAsset(`/ui/v2/mail/image?id=${encodeURIComponent(id)}`)');
    case 'chat-feature.js':
      source = replace(source,'id=>`/ui/v2/mail/image?id=${encodeURIComponent(id)}`','id=>demoAsset(`/ui/v2/mail/image?id=${encodeURIComponent(id)}`)');
      source = replace(source,'id=>`/ui/v2/chat/asset?id=${encodeURIComponent(id)}`','id=>demoAsset(`/ui/v2/chat/asset?id=${encodeURIComponent(id)}`)');
      for (const [from,to] of [
        ['当前浏览器无法使用麦克风录音，请使用支持录音的 HTTPS 浏览器。','交互稿不使用真实麦克风。可以查看录音面板。'],
        ['本浏览器不支持定位。你仍可以手填。','交互稿不请求定位。可以手填示例地点。'],
        ['本浏览器未授权系统通知。取消勾选它仍可保存问候。','交互稿不会发送系统通知；可关闭这项继续演示。'],
        ['手机可调用设备相机；没有相机入口时，浏览器会打开文件选择。','交互稿不调用相机；选照片时会使用一张示例图片。'],
        ['剪贴板未授权，请在详情里选中正文复制。','交互稿不写入系统剪贴板。可以在详情选中文字。']
      ]) source=replace(source,from,to);
      return importDemo('demoAsset, demoNavigator as navigator, DemoNotification as Notification') + source;
    case 'mailbox-diary.js':
      return importDemo('DemoNotification as Notification') + replace(source,'当前浏览器没有授予通知权限；站内信仍可收取。','交互稿不发送系统通知；仍可查看演示来信。');
    case 'mailbox-letters.js':
      return replace(source,'预约由手帐服务检查投递；错过后下次上线补投。同一预约只寄一次。','这里只演示预约流程，不会真的寄出；刷新后恢复样例。');
    case 'mailbox.js':
      return importDemo('DemoNotification as Notification') + source;
    default:return source;
  }
}

const esbuild = esbuildArg || process.env.ESBUILD || 'esbuild';
const tmpRoot = realpathSync(tmpdir());
const temp = mkdtempSync(join(tmpRoot,'this-life-static-'));
try {
  for(const name of readdirSync(web).filter(name=>/^[\w-]+\.js$/.test(name)&&name!=='chat-notify.js')) {
    writeFileSync(join(temp,name),adapt(name,read(join(web,name))));
  }
  const script = execFileSync(esbuild,[join(temp,'app.js'),'--bundle','--platform=browser','--format=iife','--target=es2022','--minify',
    '--legal-comments=none',...aliases.map(name=>`--alias:node:${name}=${normalPath(join(tools,'server-only.mjs'))}`)],
  {encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; worker-src 'none'";
  let html = read(join(web,'index.html')).replace(/^ *<(?:button|dialog)[^>]+id="life-settings-(?:entry|side|dialog)".*\n/gm,'');
  if (review) {
    const icon = 'data:image/svg+xml;base64,'+readFileSync(join(web,'life-mark.svg')).toString('base64');
    html = replace(html,'<html lang="zh-CN">','<html lang="zh-CN" data-theme="life-v02" data-preview="chat-review">');
    html = replace(html,'href="/media/avatars_life_lily.png"',`href="${icon}"`);
    html = html.replace(/<img\b[^>]*>/g, tag=>tag.replace(/ src="\/(?:media|mail)\/[a-z0-9_]+\.png"/g,' data-legacy-art'));
    // Follow the live cascade; review-only adjustments go last and never ship with the app.
    const tokens = read(join(root,'docs','design','v02','life-tokens.css'));
    const styles = [read(join(web,'life-v02.css')),read(join(tools,'chat-review.css'))];
    html = replace(html,'</head>',`  <style>\n${tokens}\n</style>\n  <style id="life-v02-style">\n${styles.join('\n')}\n</style>\n</head>`);
  }
  const localAsset = p => files[p] ?? (()=>{throw new Error(`Unbundled image: ${p}`);})();
  html = html.replace(/(href|src)="(\/(?:mail|media)\/[a-zA-Z0-9_]+\.png)"/g,(_,attr,path)=>`${attr}="${localAsset(path)}"`);
  html = html.replace(/<link rel="stylesheet" href="\/([\w.-]+\.css)">/g,(_,name)=>{
    const css=read(join(web,name));
    const localCss=css.replace(/url\(["']?(\/(?:media|mail)\/[^\s'"\)]+)["']?\)/g,(_,path)=>`url("${localAsset(path)}")`);
    return `<style>\n${localCss}\n</style>`;
  });
  html = replace(html,'<meta charset="utf-8">',`<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`);
  html = replace(html,'<title>此生 · 手帐</title>',(review?'<title>此生 · 聊天交互评审稿</title>':'<title>此生 · 静态交互稿</title>'));
  html = replace(html,'  <script src="/app.js" type="module"></script>','');
  html = replace(html,'<span class="edition" id="edition">网页版</span>','<span class="edition" id="edition">交互稿</span>');
  html = replace(html,'正在连接本机','正在加载示例');
  html = replace(html,'本机试用手帐','示例内容 · 刷新还原');
  html = replace(html,'<body>',review?'<body class="static-life-preview">':`<body class="static-life-preview">\n  <style>\n  .static-life-preview .demo-chip { position:fixed; z-index:8; right:max(9px,env(safe-area-inset-right)); top:max(6px,env(safe-area-inset-top)); color:#3f452b; background:#fffaf3; border:1px solid #c5bda8; border-radius:4px; padding:2px 6px; font:11px/1.45 system-ui,sans-serif; pointer-events:none; }\n  @media(max-width:680px){.static-life-preview .demo-chip { top:auto; bottom:calc(env(safe-area-inset-bottom) + 48px); right:max(5px,env(safe-area-inset-right)); } .static-life-preview:has(.shell[data-view="chat"]) .demo-chip{display:none} }\n  </style>\n  <span class="demo-chip">静态交互稿 · 示例数据</span>`);
  const boot = `<script>globalThis.__THIS_LIFE_DEMO_ART__=${json(files)};</script>\n<script>\n${script.replaceAll(/<\/script/gi,'<\\/script')}\n</script>`;
  html = replace(html,'</body>',()=>`${boot}\n</body>`);
  writeFileSync(output,html);
  console.log(`${output} (${Buffer.byteLength(html,'utf8')} bytes; offline single file)`);
} finally {
  const resolved = realpathSync(temp);
  if (dirname(resolved)===tmpRoot&&basename(resolved).startsWith('this-life-static-')) rmSync(resolved,{recursive:true,force:true});
}
