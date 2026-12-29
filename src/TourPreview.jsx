import React, { useEffect, useRef, useState } from 'react';
import './tour-preview.css';

const variants = ['A · Guided', 'B · Illustrated', 'C · Try it', 'D · Story', 'Current'];
const steps = [
  ['Set your preferences', 'Choose your class year, interests and timing, then activate email alerts.'],
  ['Follow a program', 'Choose “Get alerts” even if applications are closed. “Save” only bookmarks it.'],
  ['Know when to apply', 'We check official pages and email you a link when an eligible opportunity opens.'],
];

function Guided({ scenes }) {
  const [active, select] = useState(0);
  return <>
    <div>
      <h2>Stop refreshing<br />career pages.</h2>
      <div className="tv-list" role="group" aria-label="Preview steps">
        {steps.map(([title, text], i) => <button type="button" key={title} aria-pressed={active === i} onClick={() => select(i)}>
          <span>0{i+1}</span><strong>{title}</strong><span aria-hidden="true">{active===i?'−':'+'}</span>
          <span className="tv-detail" aria-hidden={active!==i}><span>{text}</span></span>
        </button>)}
      </div>
    </div>
    <div className="tv-stage af-scene" data-static="true">
      {scenes.map((Scene,i) => <div key={i} className="af-story" aria-hidden={i!==active}><Scene /></div>)}
    </div>
  </>;
}

function Ink({ i }) {
  return <svg className="tv-ink" viewBox="0 0 200 130" fill="none" stroke="#152029" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {i===0 ? <g transform="rotate(-6 100 65)">
      <path fill="white" d="M49 26Q46 23 56 23L145 25Q151 26 151 32L149 108L49 107Z"/>
      <path fill="#93e6f9" d="M49 41V25L150 26V43Z"/>
      <path d="M58 33h1m8 0h1m8 0h1M64 60h70M64 77h70M64 94h70"/>
      {[86,117,95].map((x,j)=><circle key={x} cx={x} cy={60+j*17} r="6" fill="#fff"/>)}
      <path fill="#152029" d="M126 87l30 16-12 2 6 13-7 3-6-13-9 9z"/>
      <path d="M33 33l-11-6m17-5-5-11m124 45 14-6"/>
    </g> : i===1 ? <g transform="rotate(9 100 65)">
      <path d="M90 31q0-24 18-14l3 11M85 98q13 28 30 0" fill="white"/>
      <path fill="#93e6f9" d="M52 95Q68 78 68 58Q68 27 100 26Q134 25 134 60Q134 78 149 95Q114 105 52 95Z"/>
      <path d="M79 59q0-13 10-18M55 91q40 7 89 0M55 44q-11 11-9 26M44 34Q27 51 31 73M143 40q13 9 14 25M155 29q16 13 17 30"/>
      <path fill="#152029" d="m149 83 6 11 13 2-10 8 2 13-11-6-12 6 3-13-10-8 13-2z"/>
    </g> : <g transform="rotate(-5 100 65)">
      <path fill="#93e6f9" d="M42 56 100 14l58 43v55H42z"/>
      <svg x="48" y="0" width="104" height="102" viewBox="48 0 104 102" overflow="hidden">
        <g className="tv-letter">
          <path fill="white" d="M57 84V30h86v61l-45 11z"/>
          <path d="M75 47h50M75 59h38"/>
        </g>
      </svg>
      <path fill="#93e6f9" d="M42 56l59 35 57-34v55H42z"/>
      <path fill="#d8f8ff" d="m42 112 53-34q6-5 13 0l50 34z"/>
      <path d="M160 36l13-10m-7 19 16-1M38 67l-18 1m15 10-11 2"/>
    </g>}
  </svg>;
}

function Illustrated() {
  const envelope = useRef(null);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < .65) return;
      setArrived(true);
      observer.disconnect();
    }, { threshold: .65 });
    observer.observe(envelope.current);
    return () => observer.disconnect();
  }, []);
  return <>
    <h2>Stop refreshing career pages.</h2>
    <ol data-arrived={arrived}>{steps.map(([title,text],i)=><li key={title} ref={i===2 ? envelope : null}>
      <Ink i={i}/><h3>{title}</h3><p>{text}</p>
    </li>)}</ol>
  </>;
}

function Interactive({ Delivery }) {
  const [stage, set] = useState(0);
  return <>
    <div>
      <h2>Stop refreshing<br/>career pages<span>.</span></h2>
      <p>Follow a program before it opens. We’ll check the official page and email you when you’re eligible to apply.</p>
      <div className="tv-actions">
        <button type="button" onClick={()=>set((stage+1)%3)}>{['Activate sample alerts','Get alerts for Summit Fellows','Try again'][stage]} <span aria-hidden="true">{stage===2?'↻':'→'}</span></button>
        <small>Step {stage+1} of 3</small>
      </div>
    </div>
    <div className="tv-example af-scene" aria-live="polite">
      {stage===2 ? <div className="af-story"><Delivery/></div> :
        <div className="tv-window">
          <div><img src="/applyfirst-mark.svg" alt=""/>ApplyFirst <small>Example</small></div>
          <div key={stage} className="tv-content">
            {stage===0 ? <>
              <h3>Your email alerts</h3>
              <dl>{[['Class year','Sophomore'],['Interest','Software Engineering'],['Timing','Openings Only']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            </> : <>
              <b>✓ Email alerts active</b><h3>Summit Fellows</h3>
              <p>Build a web app with a mentor over six weeks.</p><small>Applications haven’t opened yet.</small>
            </>}
          </div>
        </div>}
    </div>
  </>;
}

export default function TourPreview({ original, scenes, story }) {
  const [variant, choose] = useState(Math.max(0, ['a','b','c','d','current'].indexOf(new URLSearchParams(location.search).get('tour'))));
  const nav = useRef(null);
  useEffect(() => {
    nav.current.scrollIntoView({block:'start', behavior:'instant'});
  }, [variant]);
  return <>
    <nav ref={nav} aria-label="Local design preview" className="tv-nav">
      {variants.map((name,i)=><button type="button" aria-pressed={variant===i} key={name} onClick={()=>{
        const url=new URL(location.href);
        url.searchParams.set('tour',['a','b','c','d','current'][i]);
        history.replaceState(history.state,'',url);
        choose(i);
      }}>{name}</button>)}
    </nav>
    {variant===4 ? original : variant===3 ? story : <section className={'af-tour tv tv-'+variant} id="product-preview" aria-label="How ApplyFirst works">
      {variant===0 ? <Guided scenes={scenes}/> : variant===1 ? <Illustrated/> : <Interactive Delivery={scenes[2]}/>}
    </section>}
  </>;
}
