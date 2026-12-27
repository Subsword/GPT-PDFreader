"""Offline integration tests; all writes use disposable repositories in the OS temporary directory."""
import os, re, subprocess, sys, tempfile
from pathlib import Path

SCRIPT=Path(__file__).resolve().parents[1]/'scripts'/'sync-source-versions.py'
CORE=('bridge.js','widget.css','widget.html','widget.js','worker.mjs')
MARK=b'PRIVATE_FIXTURE_NEVER_EXPORT'

def cmd(args,cwd,ok=True):
    r=subprocess.run(args,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,env={**os.environ,'PYTHONUTF8':'1'})
    output=r.stdout.decode('utf-8','replace')
    if ok and r.returncode: raise AssertionError(output)
    if not ok and not r.returncode: raise AssertionError('Unexpected success: '+output)
    return output.strip()

def git(repo,*args):
    return cmd(['git','-c','safe.directory='+repo.as_posix(),'-c','core.hooksPath='+os.devnull,*args],repo)

def write(repo,name,data):
    p=repo/name; p.parent.mkdir(exist_ok=True,parents=True); p.write_bytes(data)

def add(repo,title):
    git(repo,'add','--all'); git(repo,'commit','-qm',title); return git(repo,'rev-parse','HEAD')

def init(p):
    p.mkdir(); git(p,'init','-q','-b','main'); git(p,'config','user.name','Synthetic test'); git(p,'config','user.email','test@example.invalid')
    git(p,'config','commit.gpgSign','false')
    for n in CORE: write(p,n,('# synthetic '+n+'\n').encode())

def main():
    # Two-component public release numbers are valid Git tags, not npm versions.
    import runpy
    syntax=runpy.run_path(str(SCRIPT))['TAG']
    assert syntax.fullmatch('v1.192') and syntax.fullmatch('v1.192.1') and not syntax.fullmatch('v1.192/unsafe')
    with tempfile.TemporaryDirectory() as temp:
        root=Path(temp); s=root/'private'; d=root/'collaboration'
        init(s); write(s,'dist/private.pdf',MARK); base=add(s,'private initial')
        init(d); write(d,'demo/host.js',b'// independent fixture\n'); dest0=add(d,'sanitized')
        write(s,'bulk.mjs',b'export const sample=1;\n'); write(s,'widget.js',b'// reviewed first change\n'); write(s,'dist/private.pdf',MARK+b' version1'); c1=add(s,'v1')
        write(s,'bridge.js',b'// reviewed second change\n'); write(s,'.openai/hosting.json',MARK); c2=add(s,'v2')
        def invoke(*args,ok=True):
            return cmd([sys.executable,str(SCRIPT),'--source',str(s),'--dest',str(d),'--source-base',base,*args],d,ok)
        def vers(num,commit): return ['--version',num+'='+commit]
        def token(output): return re.search(r'PLAN_SHA256=([0-9a-f]{64})',output)[1]
        vs=vers('v1.0.1',c1)+vers('v1.0.2',c2)
        plan=invoke(*vs,'--show-diff'); h=token(plan)
        assert 'reviewed first change' in plan and 'reviewed second change' in plan and MARK.decode() not in plan
        assert not git(d,'tag','--list') and git(d,'rev-parse','HEAD')==dest0
        assert 'Plan token' in invoke(*vs,'--apply','0'*64,ok=False)
        invoke(*vs,'--apply',h)
        assert git(d,'tag','--list').splitlines()==['v1.0.1','v1.0.2']
        assert git(d,'show','v1.0.1:widget.js')=='// reviewed first change' and git(d,'show','v1.0.2:bridge.js')=='// reviewed second change'
        names=git(d,'ls-tree','--name-only','-r','v1.0.2').splitlines()
        assert names==sorted([*CORE,'bulk.mjs','demo/host.js','docs/source-snapshots.json'])
        assert git(d,'show','v1.0.2:bulk.mjs')=='export const sample=1;'
        assert git(d,'show','v1.0.2:demo/host.js')=='// independent fixture'
        assert not git(d,'status','--porcelain') and git(d,'rev-parse','HEAD')==dest0
        assert git(s,'rev-parse','HEAD')==c2 and not git(s,'status','--porcelain') and not git(s,'tag','--list')
        cmd(['git','-c','safe.directory='+d.as_posix(),'cat-file','-e',c1+'^{commit}'],d,ok=False)
        print('PASS: two selected versions -> distinct commits/tags and ledger, fixtures preserved; source history and private files excluded.')
        git(d,'merge','--ff-only','export/source-snapshots')
        write(d,'widget.js',b'// other agent edit\n'); add(d,'other agent')
        write(s,'widget.js',b'// conflicting edit upstream\n'); clash=add(s,'clash')
        assert 'Both sides changed widget.js' in invoke(*vers('v1.0.3',clash),ok=False)
        print('PASS: conflicting source/agent changes abort without new tag.')
        git(s,'switch','-qc','alternate',c2)
        write(s,'new-widget.ts',b'export const demo=1;\n'); new=add(s,'new file')
        assert '--ack-manual' in invoke(*vers('v1.0.3',new),ok=False)
        safe=invoke(*vers('v1.0.3',new),'--ack-manual','new-widget.ts'); assert 'PRESERVE collaboration change: widget.js' in safe
        write(s,'bridge.js',b'const secret = "'+b'x'*20+b'";'); bad=add(s,'deliberate private fixture')
        assert 'Potential private/binary' in invoke(*vers('v1.0.3',bad),'--ack-manual','new-widget.ts',ok=False)
        print('PASS: unreviewed new file and secret-shaped text blocked; single-side agent edits preserved.')
        write(d,'untracked.txt',b'not part of snapshot')
        assert 'dirty' in invoke(*vers('v1.0.3',new),'--ack-manual','new-widget.ts','--apply',token(safe),ok=False)
        git(d,'add','untracked.txt'); git(d,'commit','-qm','unrelated agent change')
        write(d,'divergence-test.txt',b'not on main yet'); ahead=add(d,'synthetic ahead')
        git(d,'update-ref','refs/remotes/origin/main',ahead); git(d,'checkout','-q','--detach','HEAD^')
        assert 'origin/main advanced or diverged' in invoke(*vers('v1.0.3',new),ok=False)
        assert git(d,'tag','--list').splitlines()==['v1.0.1','v1.0.2']
        print('PASS: dirty checkout and remote-tracking divergence blocked; no external network, no actual release.')
        git(d,'switch','main')
        write(d,'old/private.pdf',MARK); add(d,'private file was once committed')
        git(d,'rm','old/private.pdf'); git(d,'commit','-qm','delete historical file')
        assert 'Restricted artifact exists in destination history' in invoke(*vers('v1.0.3',new),ok=False)
        print('PASS: an already-deleted restricted artifact in collaboration history blocks export.')

if __name__=='__main__': main()

