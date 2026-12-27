"""Собирает THIRD-PARTY-NOTICES.txt. Запуск из корня после npm install: python3 scripts/notices.py"""
import json,subprocess,glob,os
out=["Пипанина использует чужие программы и материалы. Ниже их авторы и тексты лицензий.\n",
"Записи рояля: Salamander Grand Piano V3, Alexander Holm, CC BY 3.0, https://creativecommons.org/licenses/by/3.0/\nУкорочены, сведены в моно и сжаты.\n"]
def add(title,d,extra=''):
    fs=sorted(f for p in ('LICENSE*','LICENCE*','COPYING*','NOTICE*') for f in glob.glob(os.path.join(d,p)) if os.path.isfile(f))
    used=[]
    for f in fs:
        t=open(f,errors='replace').read().strip()
        k=' '.join(t.split())
        texts.setdefault(k,(len(texts)+1,t)); used.append(str(texts[k][0]))
    out.append(f"\n{title}\n{extra}"+(f"\nТексты лицензий: {', '.join(sorted(set(used),key=int))}" if used else "\nОтдельного файла лицензии в пакете нет, условия по названию лицензии (тексты ниже)."))
    return bool(fs)
for f,t in [('Bravura','Нотные знаки Bravura, Steinberg, SIL OFL 1.1'),('Commissioner','Шрифт Commissioner, SIL OFL 1.1')]:
    out.append(f"\n{'='*70}\n{t}\n\n"+open(f'src/core/assets/fonts/{f}-LICENSE.txt').read())
missing=[]; texts={}
for n in ['svelte','@tauri-apps/api','opensheetmusicdisplay','typescript-collections','jszip','pako','lie','immediate','setimmediate','readable-stream','core-util-is','inherits','isarray','process-nextick-args','safe-buffer','string_decoder','util-deprecate']:
    p=json.load(open(f'node_modules/{n}/package.json'))
    if not add(f"{n} {p['version']} ({p.get('license')})",f'node_modules/{n}'): missing.append(n)
# VexFlow вшит внутрь OpenSheetMusicDisplay, отдельного пакета нет
if not add('vexflow 1.2.93 (MIT)','scripts/licenses/vexflow'): missing.append('vexflow')
m=json.loads(subprocess.check_output(['cargo','metadata','--format-version','1','--filter-platform','x86_64-pc-windows-gnu','--manifest-path','src-tauri/Cargo.toml']))
ids={p['id']:p for p in m['packages']}; nodes={n['id']:n for n in m['resolve']['nodes']}
seen=set(); todo=[m['resolve']['root']]
while todo:
    i=todo.pop()
    if i in seen: continue
    seen.add(i)
    todo+= [d['pkg'] for d in nodes[i]['deps'] if any(k['kind'] is None for k in d['dep_kinds'])]
seen.discard(m['resolve']['root'])
for p in sorted((ids[i] for i in seen),key=lambda p:p['name']):
    if not add(f"{p['name']} {p['version']} ({p['license']})",os.path.dirname(p['manifest_path']),f"Авторы: {', '.join(p['authors'])}\n{p.get('repository') or ''}"): missing.append(f"{p['name']} {p['license']}")
out+= [f"\n{'='*70}\nТекст лицензии {n}\n\n{t}" for n,t in texts.values()]
open('THIRD-PARTY-NOTICES.txt','w').write('\n'.join(out))
print(len(seen),'crates; without license file:',missing)
print(sorted({ids[i]['license'] for i in seen}))
