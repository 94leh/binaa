import re
import os
d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
core=re.sub(r'//#worker-only-start.*?//#worker-only-end\n?','',open(d+'src/core.js',encoding='utf-8').read(),flags=re.S)
css=open(d+'client/style.css',encoding='utf-8').read()
app=open(d+'client/app.js',encoding='utf-8').read()
adhan=open(d+'client/vendor/adhan.umd.min.js',encoding='utf-8').read()
adhan=re.sub(r'//# sourceMappingURL=.*','',adhan)
# النسخة التجريبية: خادم وهمي قبل app.js، وتعديل شاشة البداية بعده (في نفس السكربت)
demo_before,demo_after=open(d+'client/demo.js',encoding='utf-8').read().split('//#demo-after-app',1)

def page(title,js):
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#16213a">
<title>{title}</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2316213a'/%3E%3Crect x='7' y='7' width='18' height='6' rx='1.5' fill='%23e0a800'/%3E%3Crect x='7' y='15' width='18' height='4' rx='1.5' fill='%23fff'/%3E%3Crect x='7' y='21' width='18' height='4' rx='1.5' fill='%23fff'/%3E%3C/svg%3E">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=Noto+Kufi+Arabic:wght@700&display=swap">
<style>:root{{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}}body{{margin:0}}img{{max-width:100%}}[hidden]{{display:none!important}}</style>
<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<dialog id="dlg"><div id="dbody"></div><div style="display:flex;justify-content:flex-start;margin-top:12px"><button class="btn sec" data-act="close">إغلاق</button></div></dialog>
<div id="toast" aria-live="polite"><span></span></div>
<script>
{adhan}
</script>
<script>
{js}
</script>
</body>
</html>
'''

real=page('بناء لمتابعة الإنجاز',core+'\n'+app)
demo=page('بناء: نسخة تجريبية',demo_before+'\n'+core+'\n'+app+'\n'+demo_after)
open(d+'public/index.html','w',encoding='utf-8').write(real)
open(d+'public/demo.html','w',encoding='utf-8').write(demo)
print(len(real),len(demo))
