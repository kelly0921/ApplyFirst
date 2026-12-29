import React, { useEffect, useRef, useState } from 'react';
import './homepage.css';
import { demoProgram, OpeningEmailPreview } from './OpeningEmailPreview';

const steps = [
  ['Turn on email alerts', 'Pick your class year, career interest and alert timing.'],
  ['Follow a program', 'Choose “Get alerts” even before applications open. “Save” only bookmarks a program.'],
  ['Get the application link', 'We check official pages and email you about openings you’re eligible for.'],
];

function Brand() {
  return <strong className="af-demo-brand"><img src="/applyfirst-mark.svg" alt="" />ApplyFirst</strong>;
}

function Setup() {
  return <div className="af-paper">
    <Brand />
    {['Class year', 'Career interest', 'Alert timing'].map((label, i) =>
      <div className="af-choice" key={label} style={{ '--row': i }}>
        <small>{label}</small><b>{['Sophomore', 'Software Engineering', 'Openings Only'][i]}</b>
      </div>)}
    <div className="af-press">Activate email alerts</div>
  </div>;
}

function Follow() {
  return <div className="af-paper af-program">
    <div className="af-demo-brand">For you</div>
    <h3>{demoProgram.name}</h3>
    <p>Build software with a team during a paid, 12-week internship.</p>
    <small>US program · First and second years</small>
    <div className="af-actions">
      <div className="af-press"><span>Get alerts</span><span>✓ Alerts on</span></div>
      <span>Save</span>
    </div>
    <div className="af-check"><span>Checking official page…</span><span>✓ Applications open</span></div>
  </div>;
}

function Delivery() {
  return <div className="af-parcel">
    <div className="af-back" /><div className="af-flap" />
    <div className="af-letter af-sample-letter"><OpeningEmailPreview miniature /></div>
    <div className="af-wing" /><div className="af-fold" />
    <span className="af-stamp">✓</span>
  </div>;
}

const scenes = [Setup, Follow, Delivery];

const TourPreview = import.meta.env.DEV ? React.lazy(() => import('./TourPreview')) : null;

export function HomeDemo({ paused }) {
  if (TourPreview && new URLSearchParams(location.search).has('tour')) {
    return <React.Suspense fallback={null}>
      <TourPreview original={<OriginalDemo />} scenes={scenes} story={<PortfolioStory paused={paused} />} />
    </React.Suspense>;
  }
  return <PortfolioStory paused={paused} />;
}

function Sky() {
  return (
    <svg className="tv-sky" aria-hidden="true" viewBox="0 0 380 210" fill="none">
      <g stroke="#17252b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path fill="white" d="M11 83q0-14 16-14 5-34 39-24 13 4 17 20 24-2 26 18zm260 81q0-12 15-14 4-25 27-21 13 2 17 15 23-4 26 20z"/>
        <path strokeDasharray="4 6" d="M5 153c34 33 68 14 49-10s-36 37 52 17"/>
        <path fill="#47d6fc" d="M348 45l4 13 12 4-12 4-4 13-4-13-12-4 12-4z"/>
        <path d="M326 39l-6-8m14 4-1-11m-16 24-9-3M16 91h18m306 80h19"/>
      </g>
    </svg>
  );
}


function PortfolioStory({ paused }) {
  const [phase, setPhase] = useState('setup');
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const stage = useRef(null);
  const previewButton = useRef(null);
  const emailDialog = useRef(null);
  const follow = useRef(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReduced(motion.matches);
      if (motion.matches) setPhase(current => current === 'setup' ? 'ready' : current === 'ready' ? current : 'mail');
    };
    sync();
    motion.addEventListener('change', sync);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= .5), {threshold:.5});
    observer.observe(stage.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    if (!restoreFocus.current) return;
    if (phase === 'mail' || phase === 'ready') {
      if (document.activeElement === document.body) (phase === 'mail' ? previewButton : follow).current?.focus({ preventScroll:true });
      restoreFocus.current = false;
    }
  }, [phase]);

  function advance(event) {
    const next = { 'tv-setup':'ready', 'tv-verify':'open', 'tv-open':'mail' }[event.animationName];
    if (next) setPhase(next);
  }

  const currentStep = phase === 'setup' ? 0 : phase === 'ready' ? 1 : 2;
  const walkthrough = [
    <>Turn on email in <strong>Alerts</strong>.</>,
    <>Choose <strong>Get alerts</strong> on a program.</>,
    paused === true ? <>Check the official site while email is paused.</>
      : <>If you’re eligible, we’ll <strong>email you the link</strong> when applications open.</>,
  ];
  return <section className="af-tour tv-3" id="product-preview" aria-labelledby="tour-heading">
    <div className="tv-pitch">
      <h2 id="tour-heading">Stop refreshing <br/>career pages.</h2>
      <p>We check the official page for you.</p>
      <ol className="af-demo-steps">
        {walkthrough.map((text, index) => (
          <li key={index} aria-current={index === currentStep ? 'step' : undefined}>
            <span aria-hidden="true">{index + 1}</span>
            <div>{text}</div>
          </li>
        ))}
      </ol>
    </div>
    <div ref={stage} className="tv-film af-scene" data-phase={phase} data-running={visible} onAnimationEnd={advance}>
      <Sky />
      <div className="af-story">
        {phase==='setup' ? <div className="tv-setup" aria-hidden="true">
          <Setup/>
          <svg className="af-pointer" viewBox="0 0 28 32"><path d="M2 2L25 18L15 19L10 29Z" fill="#15263e" stroke="white" strokeWidth="2.2" strokeLinejoin="round"/></svg>
        </div> : phase==='mail' ? <Delivery/> :
          <div className="af-paper tv-match">
            <div className="af-demo-brand"><img src="/applyfirst-mark.svg" alt=""/>For you</div>
            <h3>{demoProgram.name}</h3>
            <p>Build software with a team during a paid, 12-week internship.</p>
            <small>US program · First and second years</small>
            <button ref={follow} aria-describedby="tv-hint" type="button" aria-disabled={phase!=='ready'} onClick={event=>{
              if (phase!=='ready') return;
              restoreFocus.current = event.detail===0;
              setPhase(reduced ? 'mail' : 'checking');
            }}>{phase==='ready' ? <><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4"/></svg>Get alerts</> : '✓ Alerts on'}</button>
          </div>}
      </div>
      <div id="tv-hint" className="tv-caption" role="status">
        {phase==='setup' && 'Maya turns on email alerts.'}
        {phase==='ready' && <span className="tv-hint">Click Get alerts to see how it works.
          <svg viewBox="0 0 56 54" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 48Q54 47 37 6M25 22 37 5 51 18"/>
          </svg></span>}
        {phase==='checking' && 'Checking the official program page…'}
        {phase==='open' && 'Applications are open!'}
        {phase==='mail' && <><span className="sr-only">Sample Microsoft Explore opening email. This is not a live opening.</span>
          <button type="button" ref={previewButton} className="af-read-sample" onClick={() => emailDialog.current.showModal()}>View full email</button>
          <button type="button" onClick={event=>{
            restoreFocus.current = event.detail===0;
            setPhase(reduced ? 'ready' : 'setup');
          }}>↻ Replay</button></>}
      </div>
    </div>
    <dialog className="af-sample-dialog" ref={emailDialog} aria-labelledby="af-sample-title"
      onClick={event => { if (event.target === event.currentTarget) emailDialog.current.close(); }}>
      <div className="af-sample-sheet">
        <div className="af-sample-title">
          <strong id="af-sample-title">Sample notification</strong>
          <button type="button" aria-label="Close notification" onClick={() => emailDialog.current.close()}>×</button>
        </div>
        {phase === 'mail' && <OpeningEmailPreview />}
      </div>
    </dialog>
  </section>;
}

function OriginalDemo() {
  const [step, setStep] = useState(0);
  const [playback, setPlayback] = useState('playing');
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const scene = useRef(null);
  const Scene = scenes[step];

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(motion.matches);
    sync();
    motion.addEventListener('change', sync);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= .5), { threshold: .5 });
    observer.observe(scene.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
    };
  }, []);

  function finish(event) {
    if (event.animationName !== 'af-sequence') return;
    if (step < 2) setStep(step + 1);
    else setPlayback('finished');
  }

  function toggle() {
    if (playback === 'finished') setStep(0);
    setPlayback(playback === 'playing' ? 'paused' : 'playing');
  }

  return <section className="af-tour" id="product-preview" aria-labelledby="tour-heading">
    <div>
      <h2 id="tour-heading">Stop refreshing<br /> career pages<span>.</span></h2>
      <div className="af-stages" role="group" aria-label="Preview steps">
        {steps.map(([label, text], index) => (
          <button type="button" key={label} aria-pressed={step === index}
            onClick={() => { setStep(index); setPlayback('finished'); }}>
            <span aria-hidden="true">{index + 1}</span>
            <strong>{label}</strong>
            <span>{text}</span>
          </button>
        ))}
      </div>
    </div>
    <div className="af-scene" ref={scene} data-running={visible && playback === 'playing'} data-static={playback === 'finished'}>
      <div className="af-story" key={step} onAnimationEnd={finish} data-step={step} role="img"
        aria-label={[
          'A sophomore selects Software Engineering and Openings Only, then activates email alerts.',
          'A student follows Microsoft Explore. ApplyFirst checks the official page for openings.',
          'A paper plane opens into a sample email for Microsoft Explore with a link to the application.',
        ][step]}>
        <Scene />
        {step < 2 && <svg className="af-pointer" viewBox="0 0 28 32">
          <path d="M2 2L25 18L15 19L10 29Z" fill="#15263e" stroke="white" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>}
      </div>
      {!reduced && <button className="af-play" type="button" onClick={toggle}>
        {playback === 'playing' ? 'Ⅱ  Pause' : playback === 'paused' ? '▷  Resume' : '↻  Replay'}
      </button>}
    </div>
  </section>;
}

const questions = [
  ['Who is ApplyFirst for?', 'Students and recent graduates looking for fellowships, research, early career programs and funding. Each program has its own requirements.'],
  ['How does the waitlist work?', 'Confirm your email within 48 hours. When a spot opens, we’ll send an invitation. Use the link or invite code to review your preferences and turn on alerts.'],
  ['How do you check for openings?', 'We monitor official program pages and review changes. Dates and requirements can change, so check the official source before you apply.'],
  ['Which emails will I get?', 'The waitlist is for confirmation and access emails. Once you join, you can activate recommendations and program alerts. Choose openings only, add deadlines, or include preparation reminders.'],
  ['Does Save turn on alerts?', 'No. Save bookmarks a program. Choose Get alerts to follow it, then activate email in Alerts. You can also get recommendations based on your preferences.'],
  ['Where do I apply?', 'You apply directly with the organization. Follow the official link in a program or email to check eligibility and submit your application.'],
];

export function HomeSteps() {
  const [active, setActive] = useState(null);
  const split = Math.ceil(questions.length / 2);
  return <section className="af-faq" aria-labelledby="faq-title">
    <div>
      <h2 id="faq-title">Common questions</h2>
      <svg className="af-chat" aria-hidden="true" viewBox="0 0 182 114" fill="white" stroke="#171c21" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#6bdefc" d="M87 38q43-17 67 3c19 19 7 38-5 45l6 19-25-13q-41 4-53-16t10-38Z"/>
        <path d="M16 37Q27 2 78 9q41 5 34 38T48 77L20 90l8-20Q9 60 16 37Z"/>
        <path fill="none" strokeWidth="5" d="M50 33q3-13 17-9t-1 17q-7 4-6 10m0 10v1m59 7h1m10-2h1m10-2h1"/>
        <path d="m132 21 4-12m6 16 13-9m-5 16 13-2"/>
      </svg>
    </div>
    <div className="af-questions">
      {[questions.slice(0, split), questions.slice(split)].map((group, column) => (
        <div className="af-question-group" key={column}>
          {group.map(([title, answer], index) => {
            const i = column * split + index;
            const open = active === i;
            return <div key={title}>
              <h3><button type="button" aria-expanded={open} aria-controls={'answer-'+i}
                onClick={() => setActive(open ? null : i)}>{title}<span aria-hidden="true"/></button></h3>
              <div id={'answer-'+i} className="af-answer" aria-hidden={!open}><div><p>{answer}</p></div></div>
            </div>;
          })}
        </div>
      ))}
    </div>
  </section>;
}
