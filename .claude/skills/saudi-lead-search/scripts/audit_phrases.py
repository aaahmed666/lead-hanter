# Runs each phrase once in a visible browser and counts what it returns, before duplicates are removed.
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[4]))
from src.config import load_config, Secrets
from src.collectors.search_engine import SearchEngineCollector
from src.scoring import is_relevant,is_excluded,is_request
c=load_config(); e=c["search_engine"]; e["headless"]=False; e["engines"]=e["engines"][:1]; e["delay_seconds"]=[2,3]; e["time_budget_seconds"]=400
qs=list(dict.fromkeys(q.strip() for q in open(sys.argv[1],encoding="utf-8") if q.strip()))
c["search_queries"]=e["fresh_queries"]=qs
k=SearchEngineCollector(c,Secrets()); n={q:[0,0,0] for q in qs}; req=[]
import time
k.out_of_time=lambda s=time.time(): time.time()-s>400
for l in k.collect():
    r=n[l.query]; r[0]+=1
    if is_relevant(l.text,c["keywords"]) and not is_excluded(l.text,c["exclude_keywords"]):
        r[1]+=1
        if is_request(l.text,c["requests"]): r[2]+=1; req.append((l.query,l.published_at,l.url,l.text[:200]))
json.dump({q:n[q]+[k.query_status.get(q)] for q in qs},open("/tmp/phrase-audit.json","w"),ensure_ascii=False)
for q in qs: print(n[q],k.query_status.get(q),q,flush=True)
for r in req: print("REQ",r)
