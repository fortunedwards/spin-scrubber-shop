import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import config from '../shared/config.json';
import nigeriaLgas from '../shared/nigeria-lgas.json';
import { startPixel, track } from './pixel.js';
import './styles.css';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const naira = (n) => `₦${n.toLocaleString('en-NG')}`;
const chat = (text) => `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`;
const TIMER_KEY = 'easy-home-scrubber-countdown-end';
const DAY_MS = 24 * 60 * 60 * 1000;

function useDailyCountdown() {
  const [remaining, setRemaining] = useState(DAY_MS);

  useEffect(() => {
    const now = Date.now();
    let endAt = now + DAY_MS;
    try {
      const stored = Number(window.localStorage.getItem(TIMER_KEY));
      if (Number.isFinite(stored) && stored > now) {
        endAt = stored;
      } else if (Number.isFinite(stored) && stored > 0) {
        endAt = stored + (Math.floor((now - stored) / DAY_MS) + 1) * DAY_MS;
      }
      window.localStorage.setItem(TIMER_KEY, String(endAt));
    } catch {
      // Keep the timer running for this visit if browser storage is unavailable.
    }

    let zeroShown = false;
    const tick = () => {
      const current = Date.now();
      if (current >= endAt) {
        if (!zeroShown) {
          zeroShown = true;
          setRemaining(0);
          return;
        }
        endAt += (Math.floor((current - endAt) / DAY_MS) + 1) * DAY_MS;
        try {
          window.localStorage.setItem(TIMER_KEY, String(endAt));
        } catch {
          // The in-memory end timestamp still keeps this visit's timer working.
        }
      }
      zeroShown = false;
      setRemaining(Math.max(0, endAt - current));
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, []);

  return remaining;
}

function CountdownTimer() {
  const remaining = useDailyCountdown();
  const totalSeconds = Math.max(0, Math.ceil(remaining / 1000));
  const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
  const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  const time = `${hours}:${minutes}:${seconds}`;

  return (
    <div className="hero-countdown" role="timer" aria-label={`Offer timer: ${time} remaining`}>
      <strong>{time}</strong>
    </div>
  );
}

function OrderCTA() {
  const saving = config.originalPrice - config.bundlePrices[0];
  return (
    <div className="section-order-wrap">
      <a className="section-order order-button" href="#order-form">ORDER NOW &amp; PAY ON DELIVERY</a>
      <div className="section-order-details">
        <span className="section-order-prices"><s>{naira(config.originalPrice)}</s><strong>{naira(config.bundlePrices[0])}</strong></span>
        <span className="section-order-below"><strong>Save {naira(saving)}</strong><span>Free delivery nationwide</span></span>
      </div>
    </div>
  );
}

const uses = [
  ['Tiles, grout and floors', 'Clean glazed floor tiles, tiled walls and grout lines with a head suited to the surface.'],
  ['Bathrooms and wet rooms', 'Use it on tubs, sinks, shower areas and other bathroom surfaces.'],
  ['Kitchen surfaces', 'Clean sinks, backsplashes and stovetops. Use a soft attachment on delicate finishes.'],
  ['Glass and windows', 'Use a soft pad and clear away grit first to help prevent scratches.'],
  ['Cars and rims', 'Use on car surfaces, headlights and rims. Test a hidden spot and keep stiff brushes away from paint.'],
  ['Narrow and curved areas', 'Use a smaller or rounded head for corners, fixtures and other awkward shapes.'],
  ['Furniture and car seats', 'Use a soft pad, test a hidden area and avoid delicate fabrics.'],
  ['Two cleaning speeds', 'Choose the lower or higher setting to suit the task and attachment.'],
];
const benefits = [
  ['Less scrubbing by hand', 'The motor spins the head, so you guide it instead of scrubbing hard.'],
  ['Reach further', 'Attach the extension pole for floors, walls and bathtubs with less bending.'],
  ['No cable in the way', 'It is rechargeable and cordless. Charge it, then move from room to room.'],
];
const inBox = ['Electric scrubber handle unit', '9 brush heads and attachments', '2 extension rods', 'USB charging cable'];
const features = [
  ['Nine interchangeable attachments', 'Attachments include flat, corner and ball brushes, plus sponge and microfiber pads. Choose a head to match the shape and finish.'],
  ['25W motor', 'A powered rotating head helps with everyday grime, soap scum and kitchen mess while you guide the scrubber.'],
  ['Two speed settings', 'Use the lower speed for a gentler pass and the higher speed for tougher buildup, checking the surface as you work.'],
  ['Adjustable extension handle', 'Two extension rods let you set up a longer handle for floors, tubs, walls and higher surfaces such as ceilings within safe reach.'],
  ['Cordless, USB rechargeable', 'Charge the built-in battery by USB, then clean without a cable trailing behind you.'],
  ['Lightweight build', 'The item weighs 400 g. The handle is stainless steel with a plastic enclosure.'],
];
const specs = [
  ['Motor', '25W'],
  ['Speeds', '2 settings'],
  ['Charging', 'USB; about 3 hours as listed'],
  ['Run time', 'Up to 90 minutes as stated on the packaging'],
  ['Handle', 'Stainless steel, with 2 extension rods'],
  ['Body', 'Plastic enclosure'],
  ['Weight', '400 g'],
  ['Dimensions', '45 × 15 × 30 cm'],
  ['Colour', 'White and black'],
];
const faqs = [
  ['What comes in the box?', 'The kit includes the electric scrubber handle unit, nine brush heads and attachments, two extension rods, and a USB charging cable.'],
  ['What are the nine attachments?', 'Attachments include flat, corner and ball brushes, plus sponge and microfiber pads. The set contains nine heads and attachments in total; see the product photos for the pieces included.'],
  ['What can I clean with it?', 'You can clean bathroom and wet-room surfaces, tiles, grout, floors, walls, narrow areas, sinks, kitchen surfaces, stovetops, glass, windows, car surfaces, headlights, rims, car seats and furniture. Match the attachment to the surface.'],
  ['Can I use it on delicate surfaces?', 'Use a soft pad where appropriate and test a hidden spot first. Do not use stiff bristles on delicate paint or soft fabrics. Avoid marble and other porous stone, and rinse grit away before cleaning glass.'],
  ['Can I use it on car seats or furniture?', 'Use a soft attachment, test an inconspicuous area first, and avoid delicate fabrics or soaking upholstery.'],
  ['How do the two speeds work?', 'Choose between two settings. Start on the lower speed for a gentler clean, then use the higher speed when the surface and attachment allow it.'],
  ['Does the handle extend?', 'Yes. The handle can be extended with the two included extension rods for floors, walls, tubs and higher surfaces such as ceilings within safe reach. The supplied product information does not give a maximum extended length.'],
  ['How does charging work, and how long does it run?', 'It is cordless and USB rechargeable. It requires about three hours to charge and up to 90 minutes of use; actual time can vary with speed and use.'],
  ['Can the whole scrubber be submerged?', 'Keep the handle, motor and charging port out of water. Use the brush heads for wet cleaning, then dry the handle and charging area before charging.'],
  ['What are the product size and weight?', 'The product has dimensions of 45 × 15 × 30 cm and a weight of 400 g.'],
  ['How do delivery and payment work?', `Delivery is free nationwide and takes 3–5 working days. Pay on delivery. A sales representative will contact you via WhatsApp within 24 hours to confirm your order.`],
];

function OrderForm() {
  const [form, setForm] = useState({ name: '', phone: '', address: '', state: '', city: '', notes: '', quantity: 1, website: '' });
  const [state, setState] = useState({ sending: false, error: '', order: null });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const availableLgas = (nigeriaLgas.lgasByState[form.state] || []).slice().sort((a, b) => a.localeCompare(b));
  const quantity = Number(form.quantity);
  const total = config.bundlePrices[quantity - 1] || config.bundlePrices[0];
  const originalTotal = config.originalPrice * quantity;
  const savings = originalTotal - total;

  async function submit(e) {
    e.preventDefault();
    setState({ sending: true, error: '', order: null });
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, quantity: Number(form.quantity) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'We could not send your order.');
      track('Lead', { value: data.total, currency: 'NGN' });
      setState({ sending: false, error: '', order: data });
    } catch (err) {
      const message = err instanceof TypeError ? 'No connection. Check your internet and try again.' : err.message;
      setState({ sending: false, error: message, order: null });
    }
  }

  if (state.order) {
    return (
      <div className="card" id="order-form" role="status">
        <h3>Order received</h3>
        <p>Your order number is <strong>{state.order.id}</strong>.</p>
        <div className="order-success-summary"><p><span>Regular total</span><s>{naira(state.order.originalTotal)}</s></p><p><span>Total · free delivery nationwide</span><strong>{naira(state.order.total)}</strong></p><p className="success-savings">You save {naira(state.order.savings)}</p></div>
        <p>A sales representative will contact you within 24 hours via WhatsApp. All order and delivery updates will be sent there.</p>
        <a className="btn" href={chat(`Hello, I just placed order ${state.order.id}.`)}>Confirm on WhatsApp</a>
      </div>
    );
  }

  return (
    <form className="card" id="order-form" onSubmit={submit}>
      <p className="form-contact-note">Delivery takes 3–5 working days. A sales representative will contact you within 24 hours via WhatsApp. All order and delivery updates will be sent there.</p>
      <label>FULL NAME<input required minLength="2" autoComplete="name" value={form.name} onChange={set('name')} /></label>
      <label>PHONE NUMBER (PREFERABLY WHATSAPP)<input required type="tel" autoComplete="tel" placeholder="080..." value={form.phone} onChange={set('phone')} /></label>
      <label>DELIVERY ADDRESS<textarea required minLength="8" rows="3" autoComplete="street-address" value={form.address} onChange={set('address')} /></label>
      <label>STATE
        <select required autoComplete="address-level1" value={form.state} onChange={(e) => setForm((current) => ({ ...current, state: e.target.value, city: '' }))}>
          <option value="">Select your state</option>
          {config.states.map((stateName) => <option key={stateName} value={stateName}>{stateName}</option>)}
        </select>
      </label>
      <label>CITY
        <select required autoComplete="address-level2" value={form.city} disabled={!form.state} onChange={set('city')}>
          <option value="">{form.state ? 'Select your city or LGA' : 'Choose a state first'}</option>
          {availableLgas.map((lga) => <option key={lga} value={lga}>{lga}</option>)}
        </select>
      </label>
      <label>NOTES (OPTIONAL)<textarea maxLength="500" rows="2" placeholder="Any additional delivery information or instructions" value={form.notes} onChange={set('notes')} /></label>
      <label>QUANTITY
        <select value={form.quantity} onChange={set('quantity')}>
          {Array.from({ length: config.maxQuantity }, (_, i) => <option key={i} value={i + 1}>{i + 1} {i === 0 ? 'unit' : 'units'} + Free Delivery - {naira(config.bundlePrices[i])}</option>)}
        </select>
      </label>
      <input className="trap" name="website" tabIndex="-1" autoComplete="off" aria-hidden="true" value={form.website} onChange={set('website')} />
      <div className="order-summary">
        <p><span>Regular price</span><s>{naira(originalTotal)}</s></p>
        <p className="order-summary-total"><span>Your total · free delivery</span><strong>{naira(total)}</strong></p>
        <p className="order-savings"><strong>Save {naira(savings)}</strong><span>Free delivery nationwide</span></p>
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
        <button className="btn order-button" disabled={state.sending}>{state.sending ? 'Sending...' : 'ORDER NOW & PAY ON DELIVERY'}</button>
      <small>We use these details only to process and deliver your order.</small>
    </form>
  );
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <nav className="nav">
        <a className="brand" href="#top" aria-label={`${config.brand}, home`}><span className="brand-mark" />{config.brand}</a>
        <div className="nav-links"><a href="#product">Product</a><a href="#features">Features</a><a href="#uses">Uses</a><a href="#delivery">Delivery</a><a href="#support">Support</a></div>
        <div className="mobile-menu-wrap" onKeyDown={(e) => { if (e.key === 'Escape') { setMenuOpen(false); e.currentTarget.querySelector('button')?.focus(); } }}>
          <button className="mobile-menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="mobile-nav-panel" onClick={() => setMenuOpen((open) => !open)}>
            <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          </button>
          <div className="mobile-nav-panel" id="mobile-nav-panel" hidden={!menuOpen}>
            <a href="#product" onClick={() => setMenuOpen(false)}>Product</a>
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#uses" onClick={() => setMenuOpen(false)}>Uses</a>
            <a href="#delivery" onClick={() => setMenuOpen(false)}>Delivery</a>
            <a href="#support" onClick={() => setMenuOpen(false)}>Support</a>
          </div>
        </div>
        <div className="nav-order-wrap">
          <a className="btn small nav-order order-button" href="#order-form">ORDER NOW</a>
        </div>
      </nav>

      <header className="hero" id="top">
        <video className="hero-video" autoPlay muted loop playsInline preload="metadata" poster="/scrubber-in-bathroom.jpg" aria-hidden="true">
          <source src="/scrubber-demo.mp4" type="video/mp4" />
        </video>
        <div className="hero-copy" id="product">
          <h1>Less scrubbing.<br />More living.</h1>
          <p className="hero-lead">A rechargeable cleaning brush with nine attachments, two speeds and an extension handle for the jobs that need a little more reach.</p>
          <CountdownTimer />
          <div className="actions">
            <a className="btn order-button" href="#order-form">ORDER NOW &amp; PAY ON DELIVERY</a>
            <a className="text-link" href={chat(`Hello, I have a question about the ${config.product}.`)}>Ask us on WhatsApp <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-price">
            <div className="hero-price-numbers"><s>{naira(config.originalPrice)}</s><strong>{naira(config.bundlePrices[0])}</strong></div>
            <div className="hero-price-details"><strong>Save {naira(config.originalPrice - config.bundlePrices[0])}</strong><span>Free delivery nationwide</span></div>
          </div>
          <div className="hero-chips" aria-label="Product highlights"><span>25W motor</span><span>9 attachments</span><span>2 speeds</span><span>USB rechargeable</span></div>
        </div>
      </header>

      <main>
        <section className="section about" id="about">
          <div className="section-kicker">ABOUT THE SCRUBBER <span>PRODUCT</span></div>
          <div className="about-heading">
            <h2>A useful little upgrade to the everyday clean.</h2>
            <p>Meet the Easy Home 9-in-1 electric spin scrubber. Its rotating brush, interchangeable heads and cordless design help make routine cleaning easier to guide from room to room.</p>
          </div>
          <div className="about-layout">
            <img className="about-kit" src="/scrubber-home-and-car.jpg" width="1500" height="1000" loading="lazy" alt="Spin scrubber shown cleaning a car, bathroom tiles and a kitchen surface" />
            <div className="about-side">
              <img src="/scrubber-attachments.jpg" width="1500" height="1000" loading="lazy" alt="Scrubber handle, brush heads, polishing pads, extension rods and charging cable arranged together" />
              <p>Nine attachments help you move between broad surfaces, corners and gentler polishing jobs. Add the extension rods when you want more reach.</p>
              <div className="stat-row"><div><strong>25W</strong><span>Motor</span></div><div><strong>09</strong><span>Attachments</span></div><div><strong>02</strong><span>Speeds</span></div></div>
            </div>
          </div>
          <OrderCTA />
        </section>

        <section className="feature-section" id="features">
          <div className="section feature-inner">
            <div className="section-kicker">THOUGHTFUL DETAILS <span>FEATURES</span></div>
            <div className="feature-heading"><h2>Power, reach, and a better fit for each task.</h2><p>Choose an attachment and speed to suit the surface. Work cordless, then add the extension rods for floors, tubs and higher spots within safe reach.</p></div>
            <div className="feature-layout">
              <div className="feature-list">
                {features.map(([title, text], i) => <article key={title}><span className="feature-number">0{i + 1}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}
              </div>
              <img src="/scrubber-long-reach.jpg" width="1402" height="1122" loading="lazy" alt="Long handled spin scrubber cleaning a bathroom floor, bathtub and window" />
            </div>
            <OrderCTA />
          </div>
        </section>

        <section className="watch-section" aria-labelledby="watch-title">
          <div className="section watch-layout">
            <div className="watch-copy">
              <div className="section-kicker">SEE IT IN ACTION <span>CORDLESS CLEANING</span></div>
              <h2 id="watch-title">A closer look at the scrubber.</h2>
              <p>Watch the product demo, then explore the attachments and surfaces it is designed for below.</p>
            </div>
            <div className="video-frame">
              <video className="inline-video" controls muted playsInline preload="metadata" poster="/scrubber-in-bathroom.jpg">
                <source src="/scrubber-demo.mp4" type="video/mp4" />
                Your browser does not support the video tag.
              </video>
            </div>
            <OrderCTA />
          </div>
        </section>

        <section className="bathroom-section" aria-labelledby="bathroom-title">
          <div className="section bathroom-layout">
            <img src="/scrubber-in-bathroom.jpg" width="1500" height="1000" loading="lazy" alt="Spin scrubber on an extension handle cleaning a bathroom floor, bathtub and shower glass" />
            <div className="bathroom-copy"><div className="section-kicker">BATHROOM CLEANING <span>LONG REACH</span></div><h2 id="bathroom-title">A little more reach for the spaces you clean most.</h2><p>Use the extension rods to guide the rotating brush across floors, tubs and tiled walls. Choose a head and speed for the surface, and start with a gentle pass.</p><OrderCTA /></div>
          </div>
        </section>

        <section className="use-section" id="uses">
          <div className="section use-inner">
            <div className="section-kicker">ROOM TO ROOM <span>WHERE IT HELPS</span></div>
            <div className="use-heading"><div><h2>One handle. Many everyday jobs.</h2><p>Pick a suitable head for the surface and start gently. A quick hidden-spot test helps protect delicate finishes.</p></div><img src="/scrubber-on-surfaces.jpg" width="1402" height="1122" loading="lazy" alt="Spin scrubber used on paving, a car, a window, stovetop, bathtub and tiled floor" /></div>
            <div className="use-grid">
              {uses.map(([title, text], i) => <article key={title}><span>0{i + 1}</span><h3>{title}</h3><p>{text}</p></article>)}
            </div>
            <p className="surface-note">Avoid marble and other porous stone. Keep stiff bristles away from delicate paint, and use a soft attachment on fabric or glass where suitable.</p>
            <OrderCTA />
          </div>
        </section>

        <section className="delivery-section" id="delivery" aria-labelledby="delivery-title">
          <div className="section delivery-inner">
            <div className="section-kicker">DELIVERY &amp; PAYMENT <span>NATIONWIDE</span></div>
            <div className="delivery-heading"><h2 id="delivery-title">A clear delivery plan, from order to doorstep.</h2><p>We deliver across Nigeria. A sales representative will contact you via WhatsApp to confirm your order and keep you updated.</p></div>
            <div className="delivery-points">
              <article><span>01</span><h3>PAYMENT ON DELIVERY</h3><p>Pay when your scrubber arrives.</p></article>
              <article><span>02</span><h3>FREE DELIVERY</h3><p>Delivery is free nationwide.</p></article>
              <article><span>03</span><h3>3–5 WORKING DAYS</h3><p>Delivery takes 3–5 working days.</p></article>
            </div>
            <OrderCTA />
          </div>
        </section>

        <section className="kit-section" id="box">
          <div className="section kit-layout">
            <div className="kit-photo"><img src="/scrubber-kit-overview.jpg" width="1448" height="1086" loading="lazy" alt="Complete spin scrubber kit with the handle, box, extension rods, brush heads and charging cable" /></div>
            <div className="kit-copy">
              <div className="section-kicker">IN THE BOX <span>READY TO CLEAN</span></div>
              <h2>Everything together in one kit.</h2>
              <ul className="kit-list">{inBox.map((item, i) => <li key={item}><span>0{i + 1}</span>{item}</li>)}</ul>
              <h3 className="spec-heading">Product details</h3>
              <dl className="spec-list">{specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              <OrderCTA />
            </div>
          </div>
        </section>

        <section className="support-section" id="support">
          <div className="section support-layout">
            <div className="support-copy">
              <div className="section-kicker">GOOD TO KNOW <span>SUPPORT</span></div>
              <h2>Questions before you order?</h2>
              <p>Here are the details on attachments, surfaces, charging and delivery.</p>
              <div className="faq-list">{faqs.map(([q, a]) => <details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div>
              <OrderCTA />
            </div>
            <div className="order-wrap">
              <div className="order-intro"><span className="brand-mark" /><p>Easy Home · {config.deliveryArea}</p><h2>Make your next clean a little easier.</h2><p>Free delivery nationwide in 3–5 working days. Pay on delivery. We’ll contact you via WhatsApp to confirm your order.</p></div>
              <OrderForm />
            </div>
          </div>
        </section>
      </main>
      <footer className="footer"><a className="brand" href="#top"><span className="brand-mark" />{config.brand}</a><span>9-in-1 Electric Spin Scrubber</span><a href="#top">Back to top ↑</a></footer>
    </>
  );
}

startPixel();
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
