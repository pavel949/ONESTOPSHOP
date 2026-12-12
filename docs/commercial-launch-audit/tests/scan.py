from pathlib import Path
import re,subprocess as s,collections,json
def git(*args): return s.check_output(['git',*args])
rules={'private key':rb'-----BEGIN (?:RSA |EC )?PRIVATE KEY-----','Stripe live':rb'sk_live_[a-zA-Z0-9]{16,}','GitHub':rb'(?:ghp_|github_pat_)[a-zA-Z0-9_]{30,}','Google key candidate':rb'AIza[\w-]{35}','AWS':rb'AKIA[A-Z0-9]{16}','webhook candidate':rb'whsec_[a-zA-Z0-9]{24,}'}
def check(data):return [k for k,r in rules.items() if re.search(r,data)]
hits=collections.defaultdict(set)
count=0
for row in git('rev-list','--objects','418513e').decode().splitlines():
 oid,_,name=row.partition(' ')
 if not name or name.endswith(('.jpg','.png','.woff2')):continue
 if git('cat-file','-t',oid).strip()!=b'blob':continue
 count+=1
 for k in check(git('cat-file','blob',oid)):hits[k].add(name)
for f in Path('dist').rglob('*'):
 if f.is_file() and f.suffix in ['.js','.html','.css','.map','.cjs']:
  for k in check(f.read_bytes()): hits[k].add(str(f))
print(json.dumps({'history_text_blobs':count,'patterns':list(rules),'paths':{k:sorted(v) for k,v in hits.items()}},indent=2))
