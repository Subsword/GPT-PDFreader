#!/usr/bin/env python3
"""Read only selected Git blobs from the private development repo. Never contacts a remote."""
import argparse
import difflib
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

BASE = 'f74e7097e714c1fd8f65ff9d1db89ef7cdf2f892'
CORE = ('bridge.js', 'widget.css', 'widget.html', 'widget.js', 'worker.mjs')
OPTIONAL = ('batch.js', 'bulk.mjs', 'db/schema.ts', 'directory.css', 'directory.html', 'directory.js', 'directory.mjs', 'drizzle/0005_preferences.sql', 'drizzle/0006_study.sql', 'drizzle/0007_edit_receipts.sql', 'drizzle/meta/0005_snapshot.json', 'drizzle/meta/0006_snapshot.json', 'drizzle/meta/0007_snapshot.json', 'drizzle/meta/_journal.json', 'format.mjs', 'knowledge.mjs', 'lookup.js', 'organize.html', 'organize.js', 'organize.mjs', 'rules.js', 'study.js', 'tests/database.mjs', 'tests/knowledge19.mjs', 'tests/upgrade19.mjs')
LEDGER = 'docs/source-snapshots.json'
QUEUE = 'refs/heads/export/source-snapshots'
OID = re.compile(r'[0-9a-f]{40}\Z')
TAG = re.compile(r'v[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?\Z')
# No generic file upload option. Denied paths are skipped by NAME, never opened.
PRIVATE = {'.openai','.git','.env','dist','build','node_modules','pages','assets','private','pdf','data'}
PRIVATE_EXT = {'.pdf','.jpg','.jpeg','.gif','.png','.webp','.pem','.key','.db','.sqlite','.zip'}
SIGNALS = (
    r'-----BEGIN [A-Z ]*PRIVATE KEY-----', r'%PDF-[0-9]', r'data:[^,\s]{0,90};base64,[A-Za-z0-9+/=]{32}',
    r'(?i)https?://[^\s"\'<>]*\.(?:chatgpt\.site|workers\.dev|pages\.dev)\b',
    r'(?i)(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{25,}|sk-[A-Za-z0-9_-]{20,})',
    r'(?i)(?:[A-Z]:[\\/]+Users[\\/]|/Users/[^/ \t]+/|/home/[^/ \t]+/)',
    r'(?i)(?:password|secret|api[_-]?key|authorization|access[_-]?token)\s*[:=]\s*["\'][^"\'\s]{10,}["\']',
    r'[A-Za-z0-9+/]{256,}={0,2}',
)

class Stop(Exception):
    pass

def run(repo, *args, data=None, check=True, extra=None):
    env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
    env.update(GIT_TERMINAL_PROMPT='0', GIT_OPTIONAL_LOCKS='0', GIT_NO_REPLACE_OBJECTS='1')
    if extra: env.update(extra)
    cmd = ['git','-c','safe.directory='+repo.as_posix(),'-c','core.hooksPath='+os.devnull,
           '-c','commit.gpgSign=false','-c','tag.gpgSign=false','-C',str(repo),*args]
    r = subprocess.run(cmd,input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=env)
    if check and r.returncode:
        raise Stop('git '+args[0]+': '+r.stderr.decode('utf-8','replace').strip())
    return r

def out(repo,*args,**opts):
    return run(repo,*args,**opts).stdout.decode('utf-8').strip()

def rootdir(path):
    p=Path(path).resolve()
    actual=Path(out(p,'rev-parse','--show-toplevel')).resolve()
    if actual!=p: raise Stop('Pass a repository ROOT, not a subdirectory.')
    return p

def oid(repo,ref,may=False):
    r=run(repo,'rev-parse','--verify','--quiet',ref+'^{commit}',check=False)
    if may and r.returncode==1: return None
    val=r.stdout.decode().strip()
    if r.returncode or not OID.fullmatch(val): raise Stop('Missing/non-SHA1 commit: '+ref)
    return val

def ancestor(repo,a,b):
    r=run(repo,'merge-base','--is-ancestor',a,b,check=False)
    if r.returncode not in (0,1): raise Stop('Cannot verify shared history.')
    return not r.returncode

def files(repo,tree):
    rows=run(repo,'ls-tree','-r','-z',tree).stdout.split(b'\0')
    ans={}
    for row in filter(None,rows):
        info,name=row.split(b'\t',1); mode,kind,blob=info.decode().split()
        ans[name.decode('utf-8')]=(mode,kind,blob)
    return ans

def read(repo,entry):
    if not entry or entry[:2]!=('100644','blob'): raise Stop('Missing/renamed/symlink/executable file; review manually.')
    if int(out(repo,'cat-file','-s',entry[2])) > 600000: raise Stop('Oversize source blob; review manually.')
    return run(repo,'cat-file','blob',entry[2]).stdout

def content(repo,entry,name):
    b=read(repo,entry)
    try: s=b.decode('utf-8')
    except UnicodeError: raise Stop('Non UTF-8 source: '+name)
    if '\x00' in s or any(re.search(p,s) for p in SIGNALS): raise Stop('Potential private/binary material in '+name+'; no contents printed. Edit source or review manually.')
    return b

def excluded(name):
    parts=name.lower().split('/')
    return any(p in PRIVATE or p.startswith('.env') for p in parts) or Path(parts[-1]).suffix in PRIVATE_EXT

def compact(obj):
    return json.dumps(obj,sort_keys=True,ensure_ascii=True,separators=(',',':')).encode()

def sha(b): return hashlib.sha256(b).hexdigest()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--source',required=True,help='Original private repository root (read only).')
    ap.add_argument('--dest',default='.',help='Independent GitHub collaboration repository root.')
    ap.add_argument('--version',metavar='vX.Y.Z=FULL_SOURCE_COMMIT',action='append',required=True)
    ap.add_argument('--source-base',default=BASE,help='First reviewed source baseline; ignored after first ledger entry.')
    ap.add_argument('--ack-manual',metavar='RELATIVE_PATH',action='append',default=[],help='Acknowledge this non-core change stays OUT of export. Does not include it.')
    ap.add_argument('--show-diff',action='store_true',help='Show reviewed, allowlisted text changes locally.')
    ap.add_argument('--apply',metavar='PLAN_SHA256',help='Write reviewed local queue and tags only. Default: read-only plan.')
    a=ap.parse_args(); s=rootdir(a.source); d=rootdir(a.dest)
    if s==d or s in d.parents or d in s.parents: raise Stop('Source and destination must be separate, non-nested Git repositories.')
    # Distinct worktrees pointing to a shared object store are NOT isolation.
    def common(repo): return (repo / out(repo,'rev-parse','--git-common-dir')).resolve()
    if common(s)==common(d): raise Stop('Source and destination must not share a Git object store.')
    head=oid(d,'HEAD'); queue=oid(d,QUEUE,True)
    if queue and not ancestor(d,head,queue) and not ancestor(d,queue,head): raise Stop('Export queue diverged from this checkout. Integrate on a clean collaboration branch first.')
    parent=queue if queue and ancestor(d,head,queue) else head
    tracking=oid(d,'refs/remotes/origin/main',True)
    if tracking and not ancestor(d,tracking,parent): raise Stop('origin/main advanced or diverged; fetch and integrate first. Never force-push.')
    remote=run(d,'remote','get-url','origin',check=False)
    if remote.returncode==0:
        valid_origin=re.compile(r'(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)Subsword/probability-chat-plugin(?:\.git)?/?\Z',re.I)
        urls=(out(d,'remote','get-url','--all','origin')+'\n'+out(d,'remote','get-url','--push','--all','origin')).splitlines()
        if not urls or any(not valid_origin.fullmatch(url) for url in urls): raise Stop('Unexpected origin or push URL; verify the private Subsword/probability-chat-plugin repository. Embedded credentials are not supported.')
        if not tracking: raise Stop('origin exists but origin/main is unknown. Fetch the correct private repository first.')
    else:
        print('NOTE: destination has no origin. Offline queue only; no link or remote freshness is implied.')
    if out(d,'symbolic-ref','-q','HEAD',check=False)==QUEUE: raise Stop('Check out main or another normal collaboration branch first.')
    # Avoid moving a branch which is active in a different worktree as well.
    if 'branch '+QUEUE in out(d,'worktree','list','--porcelain').splitlines(): raise Stop('Export queue is checked out; switch that worktree to a normal branch.')
    dest_tree=files(d,parent)
    # A deleted private artifact in old *destination* history would still travel with a new branch.
    # Reject by name across all candidate ancestors without opening restricted blob contents.
    historically_named=run(d,'log','--format=','--name-only','--no-renames','-z',parent).stdout.split(b'\0')
    if any(excluded(name.lstrip(b'\n').decode('utf-8')) for name in historically_named if name.strip()):
        raise Stop('Restricted artifact exists in destination history. Use a separately reviewed, sanitized collaboration repository.')
    if LEDGER in dest_tree:
        ledger=json.loads(read(d,dest_tree[LEDGER]))
        if ledger.get('schema')!=1 or not ledger.get('versions'): raise Stop('Unexpected mapping ledger; review manually.')
        prev=ledger['versions'][-1]['source_commit']
    else:
        if not OID.fullmatch(a.source_base): raise Stop('Use full lowercase SHA1 for baseline.')
        prev=oid(s,a.source_base); ledger={'schema':1,'initial_source_commit':prev,'versions':[]}
    if not OID.fullmatch(prev) or oid(s,prev)!=prev: raise Stop('Recorded source baseline unavailable.')
    if run(d,'cat-file','-e',prev+'^{commit}',check=False).returncode==0: raise Stop('Original source history exists in destination; use an independently initialized sanitized checkout.')
    requested=[]; names=set()
    for value in a.version:
        tag,sep,commit=value.partition('=')
        if not sep or not TAG.fullmatch(tag) or not OID.fullmatch(commit): raise Stop('Expected vX.Y.Z=full-lowercase-source-commit.')
        if tag in names or any(tag in (i['tag'],i.get('public_tag')) for i in ledger['versions']) or any(tag in (i.get('compatibility_tag'),i.get('public_tag')) for i in ledger.get('public_release_mapping',[])) or run(d,'show-ref','--verify','--quiet','refs/tags/'+tag,check=False).returncode==0: raise Stop('Tag already exists: '+tag)
        if oid(s,commit)!=commit: raise Stop('Unknown source commit: '+commit)
        requested.append((tag,commit)); names.add(tag)
    core={p:content(d,dest_tree.get(p),p) for p in (*CORE,*OPTIONAL) if p in dest_tree}
    original=prev; plans=[]; payload=[]; ack=set(a.ack_manual); seen_manual=set()
    if run(d,'status','--porcelain','--untracked-files=normal').stdout:
        if a.apply: raise Stop('Destination working tree is dirty. Commit/review your demo or agent changes before exporting. Nothing changed.')
        print('NOTE: destination working tree has uncommitted edits. Preview reads committed objects only; apply will refuse.')
    for tag,commit in requested:
        if not ancestor(s,prev,commit) or (prev==commit and (ledger['versions'] or plans)): raise Stop('Versions must advance in original Git history, oldest first.')
        old,new=files(s,prev),files(s,commit)
        paths={p for p in set(old)|set(new) if old.get(p)!=new.get(p)}
        manual=sorted(p for p in paths if p not in (*CORE,*OPTIONAL) and not excluded(p)); seen_manual.update(manual)
        print(f'{tag}: {prev[:12]} -> {commit[:12]} | restricted files skipped: {sum(excluded(p) for p in paths)}')
        for p in manual: print('  MANUAL (will NOT export): '+p)
        if set(manual)-ack: raise Stop('Review these non-core paths locally; repeat --ack-manual for each intentional omission. To include a new legitimate source file, review the policy in a separate PR.')
        delta={}; state={}
        for p in (*CORE,*OPTIONAL):
            if p in OPTIONAL and p not in old and p not in new: continue
            if p in OPTIONAL and p in old and p not in new: raise Stop('Reviewed source deletion requires a manual migration: '+p)
            before=content(s,old.get(p),p) if p in old else None
            after=content(s,new.get(p),p)
            current=core.get(p)
            if before==after and current!=before: print('  PRESERVE collaboration change: '+p)
            if before!=after and current!=after:
                if current!=before: raise Stop('Both sides changed '+p+'; manually reconcile on a reviewed collaboration branch. No version written.')
                print('  EXPORT '+p); delta[p]=after; core[p]=after
                if a.show_diff: print(''.join(difflib.unified_diff((before or b'').decode().splitlines(True),after.decode().splitlines(True),fromfile='base/'+p,tofile='candidate/'+p)))
            if p in core: state[p]=sha(core[p])
        rec={'tag':tag,'source_commit':commit,'exported_core_sha256':sha(compact(state)),'changed_core_files':sorted(delta)}
        plans.append(rec); ledger['versions'].append(rec)
        payload.append((tag,delta,(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n').encode()))
        prev=commit
    if ack-seen_manual: raise Stop('A manual acknowledgement matched no changed path; check spelling.')
    stamp=sha(compact({'schema':1,'checkout_head':head,'base_parent':parent,'queue':queue,'tracking':tracking,'original':original,'versions':plans,'ack':sorted(ack)}))
    print('PLAN_SHA256='+stamp)
    if not a.apply: print('DRY RUN: no contacts, file writes, refs or tags. Review --show-diff before applying.'); return
    if a.apply!=stamp: raise Stop('Plan token does not match current inputs. Preview again.')
    if plans[0]['source_commit']==original: raise Stop('Baseline-only dry run; no new source version to queue.')
    # Build trees in an isolated temporary index, never touch the user's checkout or staging area.
    # Branch and lightweight tags are created together via one local atomic ref transaction.
    updates=[]; current=parent
    with tempfile.TemporaryDirectory() as tmp:
        env={'GIT_INDEX_FILE':str(Path(tmp,'index'))}
        for tag,delta,record in payload:
            run(d,'read-tree',current,extra=env)
            for p,b in {**delta,LEDGER:record}.items():
                blob=out(d,'hash-object','-w','--stdin',data=b)
                run(d,'update-index','--add','--cacheinfo','100644,'+blob+','+p,extra=env)
            tree=out(d,'write-tree',extra=env)
            current=out(d,'commit-tree',tree,'-p',current,'-m','Export reviewed source snapshot '+tag)
            updates.append(f'create refs/tags/{tag} {current}')
        updates.append(f'update {QUEUE} {current} '+(queue or '0'*40))
        run(d,'update-ref','--stdin',data=('\n'.join(['start',*updates,'prepare','commit',''])).encode())
    print(f'LOCAL QUEUE: {QUEUE} {current}. No push, GitHub Release or Sites deployment occurred.')

if __name__=='__main__':
    try: main()
    except (Stop,ValueError,KeyError,OSError) as exc:
        print('STOP:',exc,file=sys.stderr); sys.exit(2)

