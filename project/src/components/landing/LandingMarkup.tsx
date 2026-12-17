// Markup converted from the approved "Optelos five-grid direction" design.
// Static on purpose: landing behaviour (prism, tabs, posters, reveals) is attached in Landing.tsx.
import { Fragment, memo, type MouseEvent } from 'react';

const SENTENCE =
  'Optelos reads your cloud spend like a receipt, strikes out the waste, and waits for a person to approve each fix.';

const cols = Array.from({ length: 12 }, (_, i) => (
  <div key={i} className="c-col" style={{ animationDelay: `${i * 0.06}s` }} />
));

const words = SENTENCE.split(' ').map((w, i) => (
  <Fragment key={i}>
    <span className="c-w" style={{ animationDelay: `${0.5 + i * 0.045}s` }}>
      {w}
    </span>{' '}
  </Fragment>
));

export const LandingMarkup = memo(function LandingMarkup({ onEnter, status }: { onEnter: () => void; status: string }) {
  const enter = (e: MouseEvent) => {
    e.preventDefault();
    onEnter();
  };
  return (
<div className="c-root" style={{width: "100%"}} data-label="Direction C: Receipt, five grids" data-canvas-width="1440" data-canvas-height="5411" data-document-role="page">


<svg width="0" height="0" style={{position: "absolute"}} aria-hidden="true" focusable="false">
<symbol id="oi-idle" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 12a17 17 0 1 0 18 0" stroke="currentColor"></path><path d="M24 5v18" stroke="#FF4A12"></path></symbol>
<symbol id="oi-disk" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M24 7a17 17 0 1 0 17 17" stroke="currentColor"></path><circle cx="24" cy="24" r="5" stroke="#FF4A12"></circle><circle cx="40" cy="8" r="3" fill="#FF4A12" stroke="none"></circle></symbol>
<symbol id="oi-db" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14c0-3 7-6 15-6s15 3 15 6v20c0 3-7 6-15 6s-15-3-15-6z" stroke="currentColor"></path><path d="M9 14c0 3 7 6 15 6s15-3 15-6" stroke="currentColor"></path><path d="M9 25c0 3 7 6 15 6s15-3 15-6" stroke="#FF4A12"></path></symbol>
<symbol id="oi-snap" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M24 5l17 8-17 8-17-8z" stroke="currentColor"></path><path d="M7 24l17 8 17-8" stroke="currentColor"></path><path d="M7 35l17 8 17-8" stroke="#FF4A12"></path></symbol>
<symbol id="oi-ip" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M24 43S9 30 9 19a15 15 0 0 1 30 0c0 11-15 24-15 24z" stroke="currentColor"></path><circle cx="24" cy="19" r="5" stroke="#FF4A12"></circle></symbol>
<symbol id="oi-commit" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="10" width="34" height="31" rx="6" stroke="currentColor"></rect><path d="M7 21h34M16 5v8M32 5v8" stroke="currentColor"></path><path d="M17 31l5 5 9-9" stroke="#FF4A12"></path></symbol>
<symbol id="oi-dev" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M31 8a17 17 0 1 0 9 27A15 15 0 0 1 31 8z" stroke="currentColor"></path><circle cx="38" cy="12" r="3" fill="#FF4A12" stroke="none"></circle></symbol>
<symbol id="oi-arrow" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M7 24h32" stroke="currentColor"></path><path d="M27 11l13 13-13 13" stroke="#FF4A12"></path></symbol>
<symbol id="oi-eye" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 24s8-14 20-14 20 14 20 14-8 14-20 14S4 24 4 24z" stroke="currentColor"></path><circle cx="24" cy="24" r="5" stroke="#FF4A12"></circle></symbol>
<symbol id="oi-chart" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M8 7v34h34" stroke="currentColor"></path><path d="M15 32l9-9 7 6 10-14" stroke="#FF4A12"></path></symbol>
<symbol id="oi-key" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="16" cy="24" r="9" stroke="currentColor"></circle><path d="M25 24h18M36 24v7M42 24v5" stroke="#FF4A12"></path></symbol>
<symbol id="oi-shield" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M24 5l16 6v12c0 10-7 17-16 20C15 40 8 33 8 23V11z" stroke="currentColor"></path><path d="M17 24l5 5 9-10" stroke="#FF4A12"></path></symbol>
<symbol id="oi-check" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M42 24a18 18 0 1 1-6-13.4" stroke="currentColor"></path><path d="M15 25l7 7 14-16" stroke="#FF4A12"></path></symbol>
<symbol id="oi-log" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="6" width="30" height="36" rx="5" stroke="currentColor"></rect><path d="M16 17h16M16 25h16M16 33h9" stroke="#FF4A12"></path></symbol>
<symbol id="oi-run" viewBox="0 0 48 48" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M24 6a18 18 0 1 0 18 18" stroke="currentColor"></path><path d="M20 17l12 7-12 7z" stroke="#FF4A12"></path></symbol>
</svg>


<section style={{position: "relative", minHeight: "980px", overflow: "hidden"}}>
<canvas className="x-prism" aria-hidden="true"></canvas>
<div className="c-cols" aria-hidden="true">
{cols}
</div>
<svg className="c-paths" viewBox="0 0 1440 980" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<path className="c-path" d="M-40 820C260 740 420 920 720 800S1180 640 1480 740" style={{animationDelay: "-2s"}}></path>
<path className="c-path" d="M-40 870C300 810 460 960 760 850S1200 710 1480 790" style={{animationDelay: "-7s", opacity: ".6"}}></path>
<path className="c-path" d="M-40 210C260 290 460 110 760 230S1180 390 1480 270" style={{animationDelay: "-4s", opacity: ".45"}}></path>
</svg>

<header style={{position: "relative", zIndex: "2", maxWidth: "1280px", margin: "0 auto", padding: "28px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px"}}>
<a href="#top" aria-label="optelos home" style={{display: "flex", alignItems: "center", gap: "12px", minHeight: "44px"}}>
<svg width="34" height="34" viewBox="0 0 34 34" role="img" aria-label="Optelos lens mark"><circle cx="17" cy="17" r="14" fill="none" stroke="#FF4A12" strokeWidth="3"></circle><circle cx="17" cy="17" r="5" fill="#F3EBB5"></circle><path d="M17 3a14 14 0 0 1 14 14" fill="none" stroke="#F3EBB5" strokeWidth="3" strokeLinecap="round"></path></svg>
<span className="c-d" style={{fontSize: "28px", fontWeight: "800", textTransform: "lowercase"}}>optelos</span>
</a>
<nav aria-label="Primary" style={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 28px", fontSize: "16px", color: "#B1ADA3"}}>
<a className="c-hide-s" href="#audit" style={{minHeight: "44px", display: "inline-flex", alignItems: "center"}}>The audit</a>
<a className="c-hide-s" href="#finds" style={{minHeight: "44px", display: "inline-flex", alignItems: "center"}}>What it finds</a>
<a className="c-hide-s" href="#guards" style={{minHeight: "44px", display: "inline-flex", alignItems: "center"}}>Guardrails</a>
<button type="button" onClick={enter} className="c-beam" style={{minHeight: "46px", padding: "0 24px", fontSize: "15px"}}>Open the demo</button>
</nav>
</header>

<div id="top" style={{position: "relative", zIndex: "1", maxWidth: "1280px", margin: "0 auto", padding: "110px 24px 0", textAlign: "center"}}>
<h1 style={{margin: "0 auto", maxWidth: "1180px", fontSize: "clamp(54px,8.6vw,136px)", lineHeight: ".92", fontWeight: 800}}><span className="c-d c-in" style={{display: "block"}}>Audit the bill.</span><span className="c-s c-in" style={{display: "block", marginTop: "10px", color: "#FF4A12", fontWeight: 400, animationDelay: ".2s"}}>Keep the change.</span></h1>
<p style={{margin: "48px auto 0", maxWidth: "660px", fontSize: "21px", lineHeight: "1.55", color: "#B1ADA3"}}>
{words}
</p>
<div className="c-in" style={{marginTop: "44px", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "16px", animationDelay: ".9s"}}>
<button type="button" onClick={enter} className="c-beam">Sign in to the demo<svg className="oi" width="22" height="22" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-arrow"></use></svg></button>
<a href="#audit" className="c-ghost">See the audit</a>
</div>

</div>
</section>


<section aria-label="The Optelos loop" style={{position: "relative", borderTop: "1px solid rgba(255,255,255,.12)", borderBottom: "1px solid rgba(255,255,255,.12)", padding: "22px 0", overflow: "hidden", display: "flex", flexDirection: "column", gap: "6px"}}>
<div className="c-marq c-m1 c-d" aria-hidden="true" style={{fontSize: "clamp(44px,6vw,88px)", fontWeight: "800", lineHeight: "1.05", textTransform: "lowercase"}}>
<span>detect</span><i className="c-sep"></i><span className="c-out">review</span><i className="c-sep"></i><span style={{color: "#FF4A12"}}>approve</span><i className="c-sep"></i><span className="c-out">apply</span><i className="c-sep"></i><span>record</span><i className="c-sep"></i>
<span>detect</span><i className="c-sep"></i><span className="c-out">review</span><i className="c-sep"></i><span style={{color: "#FF4A12"}}>approve</span><i className="c-sep"></i><span className="c-out">apply</span><i className="c-sep"></i><span>record</span><i className="c-sep"></i>
</div>
<div className="c-marq c-m2 c-s" aria-hidden="true" style={{fontSize: "clamp(44px,6vw,88px)", lineHeight: "1.05", color: "#F3EBB5"}}>
<span>approval before every run</span><i className="c-sep"></i><span className="c-out">a history of every change</span><i className="c-sep"></i>
<span>approval before every run</span><i className="c-sep"></i><span className="c-out">a history of every change</span><i className="c-sep"></i>
</div>
<p style={{position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", margin: "0"}}>Detect, review, approve, apply, record. Approval before every run, and a history of every change.</p>
</section>


<section id="audit" style={{position: "relative", overflow: "hidden", padding: "140px 24px 120px"}}>
<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" style={{position: "absolute", inset: "0", width: "100%", height: "100%"}}>
<line className="c-axis" x1="0" y1="100" x2="100" y2="0" pathLength="1" vectorEffect="non-scaling-stroke"></line>
<line className="c-axis" x1="0" y1="66" x2="100" y2="34" pathLength="1" vectorEffect="non-scaling-stroke" style={{animationDelay: ".7s"}}></line>
</svg>
<div style={{position: "relative", maxWidth: "1280px", margin: "0 auto", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "72px"}}>
<div style={{flex: "1 1 440px", minWidth: "0"}}>
<h2 className="c-d" style={{margin: "0", fontSize: "clamp(44px,6.2vw,96px)", lineHeight: ".95", fontWeight: "800"}}>Your cloud bill, with a <span className="c-s" style={{color: "#FF4A12"}}>red pen.</span></h2>
<p style={{margin: "28px 0 0", maxWidth: "500px", fontSize: "19px", lineHeight: "1.6", color: "#B1ADA3"}}>Optelos goes through the bill line by line and strikes out what looks idle, oversized or orphaned. A person with permission still has to approve each fix before anything runs. The receipt is a drawing with made-up sample figures.</p>
<ul className="c-legend" aria-label="Receipt marks">
<li><svg className="oi" width="28" height="28" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-idle"></use></svg>Struck out by a scan</li>
<li><svg className="oi" width="28" height="28" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-check"></use></svg>Stamped after approval</li>
<li><svg className="oi" width="28" height="28" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-log"></use></svg>Kept in the history</li>
</ul>
</div>
<div style={{flex: "1 1 440px", minWidth: "0", display: "flex", justifyContent: "center", padding: "24px 0 40px"}}>
<div style={{position: "relative", width: "min(100%,430px)"}}>
<div className="c-receipt">
<div style={{padding: "30px 28px 8px"}}>
<div className="c-d" style={{fontSize: "26px", fontWeight: "800", textAlign: "center", textTransform: "lowercase", letterSpacing: "-.03em"}}>optelos audit</div>
<div style={{textAlign: "center", fontSize: "12px", marginTop: "4px", color: "#5C564B"}}>Sample receipt, not a real bill</div>
<div style={{borderTop: "2px dashed #141210", margin: "18px 0 6px"}}></div>
<div className="c-row"><span>Compute instance, idle</span><span>412.00</span><span className="c-strike" style={{animationDelay: ".9s"}}></span></div>
<div className="c-row"><span>Database, oversized</span><span>780.00</span><span className="c-strike" style={{animationDelay: "1.3s"}}></span></div>
<div className="c-row"><span>Old snapshots</span><span>96.00</span><span className="c-strike" style={{animationDelay: "1.7s"}}></span></div>
<div className="c-row"><span>Public bucket scan</span><span>review</span></div>
<div style={{borderTop: "2px dashed #141210", margin: "6px 0"}}></div>
<div className="c-row" style={{fontWeight: "600"}}><span>Waste found</span><span>1,288.00</span></div>
<div className="c-row" style={{fontWeight: "600", color: "#B8340A"}}><span>Awaiting approval</span><span>3 items</span></div>
<svg viewBox="0 0 200 20" width="100%" height="34" preserveAspectRatio="none" aria-hidden="true" style={{display: "block", margin: "18px 0 6px"}}><line x1="0" y1="10" x2="200" y2="10" stroke="#141210" strokeWidth="20" strokeDasharray="2 3 5 2 3 6 2 2 4 3 2 5 3 2 6 2 3 4 2 3 5 2 4 3 2 6 3 2 5 2 3 4 6 2 3 2 5 3 2 4"></line></svg>
</div>
<svg width="100%" height="14" aria-hidden="true" style={{display: "block"}}><defs><pattern id="zigc" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0H14L7 14z" fill="#F3EEE0"></path></pattern></defs><rect width="100%" height="14" fill="url(#zigc)"></rect></svg>
</div>
<div className="c-stamp">APPROVED</div>
</div>
</div>
</div>
</section>


<section id="finds" className="c-paper" style={{position: "relative", padding: "120px 24px"}}><div className="x-wrap">
<h2 className="c-d x-h x-blur">Seven kinds of waste Optelos <span className="x-hl">checks for.</span></h2>
<div className="x-bench"><div className="x-tabs"><button type="button" className="x-tab on" data-i="0"><span className="x-hl">Idle compute</span></button><button type="button" className="x-tab" data-i="1"><span className="x-hl">Orphaned disks</span></button><button type="button" className="x-tab" data-i="2"><span className="x-hl">Oversized databases</span></button><button type="button" className="x-tab" data-i="3"><span className="x-hl">Old snapshots</span></button><button type="button" className="x-tab" data-i="4"><span className="x-hl">Unused IPs</span></button><button type="button" className="x-tab" data-i="5"><span className="x-hl">Commitment gaps</span></button><button type="button" className="x-tab" data-i="6"><span className="x-hl">Dev left running</span></button></div><div className="x-stage"><div className="x-pane on"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="k" x="20" y="30" width="280" height="110" rx="4"></rect><path className="o m" d="M30 126L70 124 100 127 140 123 170 126 210 124 250 127 290 125"></path><text x="30" y="52">CPU use</text></svg><p className="x-desc">Instances sitting near zero use.</p><p className="x-fix"><b>Playbook:</b> Stop or downsize the instance. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="k" x="20" y="55" width="90" height="70" rx="4" strokeDasharray="5 5"></rect><text x="36" y="95">no host</text><path className="o m" d="M112 90H150M170 90H205"></path><circle className="k" cx="255" cy="90" r="45"></circle><circle className="o" cx="255" cy="90" r="9"></circle></svg><p className="x-desc">Volumes with no instance attached.</p><p className="x-fix"><b>Playbook:</b> Snapshot, then delete the volume. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="k" x="100" y="15" width="120" height="150" rx="4"></rect><rect className="f" x="104" y="138" width="112" height="23" rx="4"></rect><text x="128" y="75">unused</text><path className="o m" d="M100 135H220"></path></svg><p className="x-desc">Capacity far above real use.</p><p className="x-fix"><b>Playbook:</b> Move to a smaller size. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="f" x="80" y="135" width="160" height="20" rx="4"></rect><rect className="k" x="84" y="107" width="152" height="20" rx="4"></rect><rect className="k" x="88" y="79" width="144" height="20" rx="4"></rect><rect className="k" x="92" y="51" width="136" height="20" rx="4"></rect><rect className="k" x="96" y="23" width="128" height="20" rx="4"></rect><text x="252" y="40">oldest</text><text x="252" y="152">in use</text></svg><p className="x-desc">Backups nobody restores from.</p><p className="x-fix"><b>Playbook:</b> Expire past the retention window. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="k" x="40" y="60" width="240" height="60" rx="4"></rect><text x="62" y="96">reserved, not attached</text><circle className="f b" cx="256" cy="90" r="8"></circle></svg><p className="x-desc">Reserved addresses billed for nothing.</p><p className="x-fix"><b>Playbook:</b> Release the address. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><path className="k" d="M20 70H300"></path><path className="o m" d="M20 115H300"></path><text x="22" y="60">on-demand rate</text><text x="22" y="138">committed rate</text><path className="o" d="M160 74V110M152 100l8 10 8-10"></path></svg><p className="x-desc">Steady workloads on on-demand rates.</p><p className="x-fix"><b>Playbook:</b> Propose a commitment for the steady part. Waits for approval.</p></div><div className="x-pane"><svg viewBox="0 0 320 180" aria-hidden="true"><rect className="k" x="20" y="70" width="280" height="40" rx="4"></rect><rect className="f" x="20" y="70" width="100" height="40" rx="4"></rect><rect className="f" x="220" y="70" width="80" height="40" rx="4"></rect><text x="138" y="95">work hours</text><text x="20" y="135">night: still on</text><text x="212" y="135">still on</text></svg><p className="x-desc">Non-prod active outside work hours.</p><p className="x-fix"><b>Playbook:</b> Schedule it off after hours. Waits for approval.</p></div></div></div></div></section>


<section id="guards" style={{position: "relative", maxWidth: "1280px", margin: "0 auto", padding: "130px 24px 120px"}}>
<h2 className="c-d" style={{margin: "0", maxWidth: "900px", fontSize: "clamp(44px,6.2vw,96px)", lineHeight: ".95", fontWeight: "800"}}>Guardrails around <span className="c-s" style={{color: "#F3EBB5"}}>every</span> change</h2>
<div className="c-big">
<div className="c-tile c-spot" style={{gridColumn: "span 2", gridRow: "span 2", minHeight: "540px"}}>
<div style={{position: "relative"}}><h3 className="c-d" style={{margin: "0 0 14px", fontSize: "clamp(38px,4.2vw,60px)", lineHeight: ".98", fontWeight: "800"}}>Approval comes first</h3><p style={{margin: "0", maxWidth: "440px", fontSize: "19px", lineHeight: "1.55", color: "#B1ADA3"}}>A change waits in review until someone with permission approves it.</p></div>
<div style={{display: "flex", flexDirection: "column", gap: "12px", position: "relative"}}>
<div className="c-mrow"><svg className="oi" width="30" height="30" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-snap"></use></svg><span>Archive snapshots past retention</span><span className="c-tag">Pending</span></div>
<div className="c-mrow"><svg className="oi" width="30" height="30" style={{color: "#F4F0E6"}} aria-hidden="true"><use href="#oi-idle"></use></svg><span>Shut down an unused instance</span><span className="c-tag c-tag-ok">Approved</span></div>
<p className="c-m" style={{margin: "4px 0 0", fontSize: "12px", color: "#8F8B82"}}>Sample items</p>
</div>
<div style={{display: "flex", alignItems: "center", gap: "18px", position: "relative"}}><span className="c-m" style={{fontSize: "14px", color: "#B1ADA3"}}>Pending</span><div className="c-switch" aria-hidden="true"><div className="c-on"></div><div className="c-knob"></div></div><span className="c-m" style={{fontSize: "14px", color: "#F3EBB5"}}>Approved</span></div>
</div>
<div className="c-tile" style={{gridColumn: "span 2"}}>
<div><h3 className="c-d" style={{margin: "0 0 10px", fontSize: "34px", fontWeight: "700"}}>Checked on the server</h3><p style={{margin: "0", maxWidth: "400px", fontSize: "17px", lineHeight: "1.55", color: "#B1ADA3"}}>The API enforces permissions. Hiding a button in the screen is not the check.</p></div>
<svg width="56" height="56" viewBox="0 0 48 48" role="img" aria-label="Lock" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><g className="c-shackle"><path d="M16 21v-5a8 8 0 0 1 16 0v5" stroke="#F4F0E6"></path></g><rect x="10" y="21" width="28" height="21" rx="5" stroke="#F4F0E6"></rect><circle cx="24" cy="30" r="3" stroke="#FF4A12"></circle><path d="M24 33v4" stroke="#FF4A12"></path></svg>
</div>
<div className="c-tile">
<div><h3 className="c-d" style={{margin: "0 0 8px", fontSize: "28px", fontWeight: "700"}}>On the record</h3><p style={{margin: "0", fontSize: "15px", lineHeight: "1.5", color: "#B1ADA3"}}>Who approved what, and when.</p></div>
<div style={{height: "80px", overflow: "hidden", WebkitMaskImage: "linear-gradient(transparent,#000 25%,#000 75%,transparent)", maskImage: "linear-gradient(transparent,#000 25%,#000 75%,transparent)"}} aria-hidden="true"><div className="c-log c-m" style={{fontSize: "13px", lineHeight: "1.9", color: "#B1ADA3"}}><div>approved, sample item</div><div>running, simulated</div><div>completed, sample item</div><div>approved, sample item</div><div>running, simulated</div><div>completed, sample item</div></div></div>
</div>
<div className="c-tile">
<div><h3 className="c-d" style={{margin: "0 0 8px", fontSize: "28px", fontWeight: "700"}}>Simulated runner</h3><p style={{margin: "0", fontSize: "15px", lineHeight: "1.5", color: "#B1ADA3"}}>In this demo a run ends on a timer. No cloud account is touched.</p></div>
<div className="c-track" aria-hidden="true"><div className="c-fill"></div></div>
</div>
</div>
</section>


<section id="flow" className="y-flow"><div className="y-wrap">
<div className="y-head"><h2 className="c-d x-h x-blur">One change, <span className="x-hl">start to finish.</span></h2><p>Five stages, five posters. In the demo the run is simulated on a timer and no cloud account is touched.</p></div>
<div className="y-row"><button type="button" className="y-card on" style={{background: "#FF4A12", color: "#08080A"}}><span className="y-num">1</span><span className="y-art"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="20" fill="none" stroke="#F4F0E6" strokeWidth="1.5"></circle><circle cx="100" cy="100" r="40" fill="none" stroke="#F4F0E6" strokeWidth="1.5"></circle><circle cx="100" cy="100" r="60" fill="none" stroke="#F4F0E6" strokeWidth="1.5"></circle><circle cx="100" cy="100" r="80" fill="none" stroke="#F4F0E6" strokeWidth="1.5"></circle><circle cx="100" cy="100" r="98" fill="none" stroke="#F4F0E6" strokeWidth="1.5"></circle><g className="y-spin"><path d="M100 100L100 2A98 98 0 0 1 185 51Z" fill="#08080A"></path></g><circle cx="48" cy="142" r="11" className="y-blink" fill="#F3EBB5"></circle></svg></span><span className="y-side">Detected</span><span className="y-txt"><b>Detected</b><span>A scan flags idle or oversized capacity.</span><em>The scan</em></span></button><button type="button" className="y-card" style={{background: "#F4F0E6", color: "#08080A"}}><span className="y-num">2</span><span className="y-art"><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M2 100Q100 -10 198 100Q100 210 2 100Z" fill="#08080A"></path><circle cx="100" cy="100" r="50" fill="#F4F0E6"></circle><g className="y-look"><circle cx="100" cy="100" r="30" fill="#FF4A12"></circle><circle cx="100" cy="100" r="12" fill="#08080A"></circle><circle cx="110" cy="90" r="6" fill="#F4F0E6"></circle></g></svg></span><span className="y-side">Reviewed</span><span className="y-txt"><b>Reviewed</b><span>A person with permission reads the proposal.</span><em>Analyst</em></span></button><button type="button" className="y-card" style={{background: "#F3EBB5", color: "#08080A"}}><span className="y-num">3</span><span className="y-art"><svg viewBox="0 0 200 200" aria-hidden="true"><rect x="10" y="10" width="88" height="88" fill="#FF4A12"></rect><path d="M102 98V10A88 88 0 0 1 190 98Z" fill="#08080A"></path><path d="M10 102H98A88 88 0 0 1 10 190Z" fill="#08080A"></path><g className="y-slot"><circle cx="146" cy="146" r="44" fill="#FF4A12"></circle></g><rect x="32" y="52" width="44" height="4" fill="#F4F0E6"></rect><rect x="32" y="40" width="28" height="4" fill="#F4F0E6"></rect></svg></span><span className="y-side">Playbook</span><span className="y-txt"><b>Playbook</b><span>The fix is matched to a written, repeatable step.</span><em>Analyst</em></span></button><button type="button" className="y-card" style={{background: "#FF4A12", color: "#08080A"}}><span className="y-num">4</span><span className="y-art"><svg viewBox="0 0 200 200" aria-hidden="true"><rect x="8" y="55" width="184" height="90" rx="45" fill="#08080A"></rect><g className="y-flip"><circle cx="53" cy="100" r="37" fill="#F4F0E6"></circle></g><rect x="20" y="165" width="12" height="28" fill="#08080A"></rect><rect x="42" y="165" width="12" height="28" fill="#08080A"></rect><rect x="64" y="165" width="12" height="28" fill="#08080A"></rect><rect x="86" y="165" width="12" height="28" fill="#08080A"></rect><rect x="108" y="165" width="12" height="28" fill="#08080A"></rect><rect x="130" y="165" width="12" height="28" fill="#08080A"></rect><rect x="152" y="165" width="12" height="28" fill="#08080A"></rect><rect x="174" y="165" width="12" height="28" fill="#08080A"></rect></svg></span><span className="y-side">Applied</span><span className="y-txt"><b>Applied</b><span>Approved changes run. In this demo, on a timer.</span><em>Manager</em></span></button><button type="button" className="y-card" style={{background: "#1b1a18", color: "#F4F0E6"}}><span className="y-num">5</span><span className="y-art"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100.0" cy="100" r="96" fill="none" stroke="#FF4A12" strokeWidth="5"></circle><circle cx="101.5" cy="99" r="85" fill="none" stroke="#F3EBB5" strokeWidth="5"></circle><circle cx="103.0" cy="98" r="74" fill="none" stroke="#FF4A12" strokeWidth="5"></circle><circle cx="104.5" cy="97" r="63" fill="none" stroke="#F3EBB5" strokeWidth="5"></circle><circle cx="106.0" cy="96" r="52" fill="none" stroke="#FF4A12" strokeWidth="5"></circle><circle cx="107.5" cy="95" r="41" fill="none" stroke="#F3EBB5" strokeWidth="5"></circle><circle cx="109.0" cy="94" r="30" fill="none" stroke="#FF4A12" strokeWidth="5"></circle><circle cx="110.5" cy="93" r="19" fill="none" stroke="#F3EBB5" strokeWidth="5"></circle><path d="M70 101l20 20 42-44" fill="none" stroke="#F4F0E6" strokeWidth="12"></path></svg></span><span className="y-side">Recorded</span><span className="y-txt"><b>Recorded</b><span>Who approved it, and when, stays on the record.</span><em>The history</em></span></button></div>
<p className="y-roles"><b>Viewer</b> read only · <b>Analyst</b> approve, sync, generate playbooks · <b>Manager</b> also apply changes · <b>Admin</b> everything</p></div></section>


<section id="start" style={{position: "relative", overflow: "hidden", padding: "150px 24px 130px", textAlign: "center", borderTop: "1px solid rgba(255,255,255,.12)"}}>
<div className="c-glow" style={{top: "auto", bottom: "-440px"}}></div>
<h2 className="c-d" style={{position: "relative", margin: "0 auto", maxWidth: "980px", fontSize: "clamp(46px,7.2vw,112px)", lineHeight: ".94", fontWeight: "800"}}>Try it on sample data</h2>
<p style={{position: "relative", margin: "28px auto 0", maxWidth: "520px", fontSize: "19px", lineHeight: "1.6", color: "#B1ADA3"}}>Sign in as the demo analyst, approve a recommendation and watch the simulated run finish.</p>
<div style={{position: "relative", marginTop: "44px", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "18px"}}><button type="button" onClick={enter} className="c-beam">Open the live demo</button><button type="button" onClick={enter} className="c-pop"><svg className="oi" width="24" height="24" style={{color: "#08080A"}} aria-hidden="true"><use href="#oi-check"></use></svg>Approve a sample fix</button></div>
</section>

<footer style={{position: "relative", maxWidth: "1280px", margin: "0 auto", padding: "24px 24px 64px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px", borderTop: "1px solid rgba(255,255,255,.1)", color: "#B1ADA3", fontSize: "15px"}}>
<span className="c-d" style={{fontSize: "22px", fontWeight: "800", color: "#F4F0E6", textTransform: "lowercase"}}>optelos</span>
<span style={{fontSize: "14px"}}>Demo build with sample data and a simulated runner. <span role="status">{status}</span></span>
</footer>
</div>

  );
});
