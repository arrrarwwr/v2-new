
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bot, Calculator, Gauge, Search, Sparkles, LayoutDashboard } from 'lucide-react';

function ContractCard({ contract, relevant = false }) {
  return (
    <div className={`contract ${relevant ? 'relevant' : ''}`}>
      <div className="contract-header">
        <div>
          <div className="score">{contract.dealScore}</div>
          <div className="small">rating / 100</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <b>{contract.ticker} {String(contract.type).toUpperCase()} ${contract.strike}</b>
          <div className="small">{contract.symbol}</div>
          <div className="small">Exp {contract.expiration} · DTE {contract.days}</div>
        </div>
      </div>
      <div className="pills">
        <span className="pill">Mid ${contract.mid}</span>
        <span className="pill">Bid/Ask {contract.bid}/{contract.ask}</span>
        <span className="pill">Spread {contract.spreadPct}%</span>
        <span className="pill">Delta {contract.delta}</span>
        <span className="pill">IV {contract.iv}</span>
        <span className="pill">Vol/OI {contract.volume}/{contract.openInterest}</span>
        <span className="pill">BE ${contract.breakeven}</span>
      </div>
      {relevant && <div className="reason">Relevant because: {contract.relevanceReason}</div>}
      <div className="reason">Warnings: {contract.warnings}</div>
    </div>
  );
}

function CalculatorPanel() {
  const [form, setForm] = useState({
    type: 'call',
    strike: 20,
    premium: 0.25,
    currentPrice: 20,
    targetPrice: 22,
    contracts: 1
  });

  const result = useMemo(() => {
    const mult = 100 * Number(form.contracts || 1);
    const premium = Number(form.premium || 0);
    const strike = Number(form.strike || 0);
    const target = Number(form.targetPrice || 0);
    const intrinsic = form.type === 'put' ? Math.max(0, strike - target) : Math.max(0, target - strike);
    const cost = premium * mult;
    const estimatedValue = intrinsic * mult;
    const estimatedPnl = estimatedValue - cost;
    const breakeven = form.type === 'put' ? strike - premium : strike + premium;
    const returnPct = cost > 0 ? (estimatedPnl / cost) * 100 : 0;
    return { cost, estimatedValue, estimatedPnl, breakeven, returnPct };
  }, [form]);

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="card">
      <h2><Calculator size={18}/> P/L Calculator</h2>
      <div className="formgrid">
        <div><label>Type</label><select value={form.type} onChange={e=>update('type', e.target.value)}><option>call</option><option>put</option></select></div>
        <div><label>Strike</label><input value={form.strike} onChange={e=>update('strike', e.target.value)} /></div>
        <div><label>Premium</label><input value={form.premium} onChange={e=>update('premium', e.target.value)} /></div>
        <div><label>Contracts</label><input value={form.contracts} onChange={e=>update('contracts', e.target.value)} /></div>
        <div><label>Current Price</label><input value={form.currentPrice} onChange={e=>update('currentPrice', e.target.value)} /></div>
        <div><label>Target Price</label><input value={form.targetPrice} onChange={e=>update('targetPrice', e.target.value)} /></div>
      </div>
      <div className="calc-result">
        <div className="stats">
          <div className="stat"><div className="small">Cost</div><b>${result.cost.toFixed(2)}</b></div>
          <div className="stat"><div className="small">Breakeven</div><b>${result.breakeven.toFixed(2)}</b></div>
          <div className="stat"><div className="small">Est. Value</div><b>${result.estimatedValue.toFixed(2)}</b></div>
          <div className="stat"><div className="small">Est. P/L</div><b>${result.estimatedPnl.toFixed(2)} ({result.returnPct.toFixed(1)}%)</b></div>
        </div>
      </div>
    </div>
  );
}

function ScannerPanel({ setResults }) {
  const [form, setForm] = useState({
    tickers: 'PLTR',
    optionType: 'call',
    targetPremium: '',
    maxPremium: '',
    minDelta: '',
    minOpenInterest: '',
    maxDays: '',
    strikeLimit: 100
  });
  const [loading, setLoading] = useState(false);

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  async function scan() {
    setLoading(true);
    try {
      const body = {
        tickers: form.tickers.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean),
        optionType: form.optionType || null,
        targetPremium: form.targetPremium || null,
        maxPremium: form.maxPremium || null,
        minDelta: form.minDelta || null,
        minOpenInterest: form.minOpenInterest || null,
        maxDays: form.maxDays || null,
        strikeLimit: form.strikeLimit,
        limit: 50,
        relevantLimit: 25
      };

      const r = await fetch('/api/options-chain', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify(body)
      });
      const data = await r.json();
      if (!r.ok || !data.ok) throw new Error(data.error || 'Scan failed');
      setResults(data);
    } catch (e) {
      setResults({ error: e.message });
    }
    setLoading(false);
  }

  return (
    <div className="card">
      <h2><Search size={18}/> Deal Scanner</h2>
      <div className="formgrid">
        <div><label>Tickers</label><input value={form.tickers} onChange={e=>update('tickers', e.target.value)} /></div>
        <div><label>Call / Put</label><select value={form.optionType} onChange={e=>update('optionType', e.target.value)}><option value="">Either</option><option>call</option><option>put</option></select></div>
        <div><label>Target Premium</label><input placeholder="0.12" value={form.targetPremium} onChange={e=>update('targetPremium', e.target.value)} /></div>
        <div><label>Max Premium</label><input placeholder="optional" value={form.maxPremium} onChange={e=>update('maxPremium', e.target.value)} /></div>
        <div><label>Min Delta</label><input placeholder="0.25" value={form.minDelta} onChange={e=>update('minDelta', e.target.value)} /></div>
        <div><label>Min OI</label><input placeholder="100" value={form.minOpenInterest} onChange={e=>update('minOpenInterest', e.target.value)} /></div>
        <div><label>Max DTE</label><input placeholder="30" value={form.maxDays} onChange={e=>update('maxDays', e.target.value)} /></div>
        <div><label>Strike Limit</label><input value={form.strikeLimit} onChange={e=>update('strikeLimit', e.target.value)} /></div>
      </div>
      <button className="primary" onClick={scan}>{loading ? 'Scanning...' : 'Scan Deals'}</button>
    </div>
  );
}

function AiChat({ setResults }) {
  const [messages, setMessages] = useState([
    { role: 'ai', text: 'Tell me what you want. Example: “Find PLTR calls around a 0.12 premium and show relevant contracts too.”' }
  ]);
  const [input, setInput] = useState('Find PLTR calls at a 0.12 premium. Also show relevant contracts near that price.');
  const [loading, setLoading] = useState(false);

  async function send() {
    if (!input.trim()) return;
    const userText = input;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: userText }]);
    setLoading(true);

    try {
      const r = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ query: userText })
      });
      const data = await r.json();
      if (!r.ok || !data.ok) throw new Error(data.error || 'AI failed');

      setMessages((m) => [...m, { role: 'ai', text: data.answer }]);
      setResults(data);
    } catch (e) {
      setMessages((m) => [...m, { role: 'ai', text: `Error: ${e.message}` }]);
    }

    setLoading(false);
  }

  return (
    <div className="card chatbox">
      <h2><Bot size={18}/> AI Options Assistant</h2>
      <div className="messages">
        {messages.map((m, i) => <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'ai'}`}>{m.text}</div>)}
      </div>
      <div className="inputrow">
        <textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={(e)=>{ if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); send(); } }} />
        <button className="primary" onClick={send}>{loading ? '...' : 'Send'}</button>
      </div>
    </div>
  );
}

function ResultsPanel({ results }) {
  if (!results) {
    return (
      <div className="card">
        <h2><Sparkles size={18}/> Results</h2>
        <div className="small">Ask the AI or run a scan.</div>
      </div>
    );
  }

  if (results.error) {
    return <div className="card"><h2>Error</h2><div className="bad">{results.error}</div></div>;
  }

  const exact = results.exactMatches || results.results || [];
  const relevant = results.relevantContracts || [];

  return (
    <div className="card">
      <h2><Gauge size={18}/> Results</h2>
      <div className="stats">
        <div className="stat"><div className="small">Raw</div><b>{results.rawCount ?? '?'}</b></div>
        <div className="stat"><div className="small">Checked</div><b>{results.limitedCount ?? '?'}</b></div>
        <div className="stat"><div className="small">Exact</div><b>{results.exactCount ?? exact.length}</b></div>
        <div className="stat"><div className="small">Relevant</div><b>{results.relevantCount ?? relevant.length}</b></div>
      </div>

      {results.aiSource && <div className="small">AI source: {results.aiSource}</div>}
      {results.aiError && <div className="warn">AI fallback used: {results.aiError}</div>}

      <h3>Exact Matches</h3>
      {exact.length ? exact.map((c) => <ContractCard key={c.symbol} contract={c} />) : <div className="reason">No exact matches. Check Relevant Contracts.</div>}

      <h3>Relevant Contracts</h3>
      {relevant.length ? relevant.map((c) => <ContractCard key={c.symbol} contract={c} relevant />) : <div className="reason">No relevant contracts found.</div>}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState('dashboard');
  const [health, setHealth] = useState(null);
  const [results, setResults] = useState(null);

  useEffect(() => {
    fetch('/api/health').then(r=>r.json()).then(setHealth).catch(()=>setHealth({}));
  }, []);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">⚡ Options Edge</div>
        <div className="sub">AI scanner, calculator, and contract rater.</div>

        <div className="nav">
          <button onClick={()=>setTab('dashboard')} className={tab==='dashboard' ? 'active' : ''}><LayoutDashboard size={16}/> Dashboard</button>
          <button onClick={()=>setTab('ai')} className={tab==='ai' ? 'active' : ''}><Bot size={16}/> AI Assistant</button>
          <button onClick={()=>setTab('scanner')} className={tab==='scanner' ? 'active' : ''}><Search size={16}/> Deal Scanner</button>
          <button onClick={()=>setTab('calculator')} className={tab==='calculator' ? 'active' : ''}><Calculator size={16}/> Calculator</button>
        </div>

        <div style={{ marginTop: 24 }} className="small">
          MarketData: <span className={health?.marketData ? 'good' : 'bad'}>{health?.marketData ? 'connected' : 'missing'}</span><br/>
          OpenAI: <span className={health?.openAI ? 'good' : 'warn'}>{health?.openAI ? 'connected' : 'fallback'}</span>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h1 style={{ margin: 0 }}>Options Edge v10</h1>
            <div className="small">Fresh app rebuild. Stable layout, chat AI, scanner, calculator, rater.</div>
          </div>
          <div className="status">
            <span className={`badge ${health?.marketData ? 'good' : 'bad'}`}>MarketData {health?.marketData ? 'ON' : 'OFF'}</span>
            <span className={`badge ${health?.openAI ? 'good' : 'warn'}`}>OpenAI {health?.openAI ? 'ON' : 'Fallback'}</span>
          </div>
        </div>

        {tab === 'dashboard' && (
          <div className="grid two">
            <div className="grid">
              <AiChat setResults={setResults} />
              <ScannerPanel setResults={setResults} />
              <CalculatorPanel />
            </div>
            <ResultsPanel results={results} />
          </div>
        )}

        {tab === 'ai' && <div className="grid two"><AiChat setResults={setResults} /><ResultsPanel results={results} /></div>}
        {tab === 'scanner' && <div className="grid two"><ScannerPanel setResults={setResults} /><ResultsPanel results={results} /></div>}
        {tab === 'calculator' && <CalculatorPanel />}
      </main>
    </div>
  );
}
