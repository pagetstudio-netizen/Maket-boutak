import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Facebook,
  Flower2,
  Home,
  Instagram,
  MapPin,
  MapPinned,
  Phone,
  Shirt,
  Store,
  Utensils,
  X,
} from 'lucide-react';
import './_group.css';

const iconChoices = [
  { label: 'Boutique', Icon: Store },
  { label: 'Mode', Icon: Shirt },
  { label: 'Cuisine', Icon: Utensils },
  { label: 'Maison', Icon: Home },
  { label: 'Fleurs', Icon: Flower2 },
];
const colorChoices = [
  { name: 'Feuille', value: '#B9F36A' },
  { name: 'Mangue', value: '#F5C563' },
  { name: 'Corail', value: '#EF866F' },
  { name: 'Lagune', value: '#8CBCC0' },
  { name: 'Hibiscus', value: '#D99BAE' },
  { name: 'Safran', value: '#E7A25E' },
];
const stages = [
  { title: 'Votre identité', hint: 'Le nom qui vous ressemble' },
  { title: 'Votre emblème', hint: 'Une signature visuelle' },
  { title: 'Vos contacts', hint: 'Restons joignables' },
  { title: 'Votre adresse', hint: 'Pour vous trouver' },
  { title: 'Vos réseaux', hint: 'En option' },
  { title: 'Récapitulatif', hint: 'Un dernier regard' },
];

type ShopIcon = (typeof iconChoices)[number]['Icon'];

export function ShopCreationWizard() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(0);
  const [color, setColor] = useState(colorChoices[0].value);
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [facebook, setFacebook] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [locationStatus, setLocationStatus] = useState('');
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const ShopMark: ShopIcon = iconChoices[selectedIcon].Icon;
  const progress = ((step + 1) / stages.length) * 100;

  const next = () => {
    if (step === 0 && name.trim().length < 2) {
      setError('Ajoutez un nom de boutique (au moins 2 caractères).');
      return;
    }
    if (step === 3 && !city.trim()) {
      setError('Indiquez votre ville ou commune pour continuer.');
      return;
    }
    setError('');
    setStep((current) => Math.min(stages.length - 1, current + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = () => {
    setError('');
    setStep((current) => Math.max(0, current - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('La localisation n’est pas disponible sur cet appareil. Saisissez votre adresse ci-dessous.');
      return;
    }
    setLocationStatus('Demande de position en cours…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationStatus('Position ajoutée. Vous pouvez continuer à compléter votre adresse.');
      },
      () => setLocationStatus('Position non partagée. Vous pouvez saisir votre adresse manuellement.'),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const finish = () => {
    setConfirmed(true);
  };

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    placeholder: string,
    options: { type?: string; maxLength?: number; autoComplete?: string } = {},
  ) => (
    <label className="scw-field">
      <span>{label}</span>
      <input
        type={options.type || 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={options.maxLength}
        autoComplete={options.autoComplete}
      />
    </label>
  );

  const renderStage = () => {
    if (confirmed) {
      return (
        <div className="scw-success">
          <div className="scw-success-mark"><CheckCircle2 size={34} /></div>
          <p className="scw-eyebrow">C’est noté</p>
          <h2>Votre boutique prend forme.</h2>
          <p className="scw-success-copy">
            Votre aperçu est prêt. Vous pourrez revenir modifier les informations à tout moment.
          </p>
          <div className="scw-final-card">
            <div className="scw-logo" style={{ backgroundColor: color }}><ShopMark size={27} /></div>
            <div><strong>{name.trim() || 'Votre boutique'}</strong><span>{city.trim() || 'Votre ville'}</span></div>
            <Check size={19} />
          </div>
          <button className="scw-button scw-primary scw-wide" onClick={() => { setConfirmed(false); setStep(0); }}>
            Revoir ma boutique <ArrowRight size={17} />
          </button>
        </div>
      );
    }
    switch (step) {
      case 0:
        return (
          <div className="scw-stage" key="identity">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">01 / 06 · Identité</span>
              <h2>Comment s’appelle votre boutique&nbsp;?</h2>
              <p>Choisissez un nom clair que vos clients retiendront.</p>
            </div>
            {field('Nom de la boutique', name, (value) => { setName(value); setError(''); }, 'Ex. Atelier Afi', { maxLength: 60 })}
            <label className="scw-field">
              <span>Description <small>Facultatif</small></span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Présentez vos produits, votre savoir-faire…"
                maxLength={800}
                rows={4}
              />
              <em>{description.length}/800</em>
            </label>
            <div className="scw-tip"><span className="scw-tip-icon"><CircleHelp size={16} /></span><span>Un nom simple et une description précise aident les clients à vous reconnaître.</span></div>
          </div>
        );
      case 1:
        return (
          <div className="scw-stage" key="emblem">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">02 / 06 · Signature visuelle</span>
              <h2>Donnez-lui un visage.</h2>
              <p>Choisissez une icône et une couleur pour votre boutique.</p>
            </div>
            <div className="scw-picker-label">Choisir une icône</div>
            <div className="scw-icon-grid">
              {iconChoices.map(({ label, Icon }, index) => (
                <button className={`scw-icon-choice ${selectedIcon === index ? 'is-selected' : ''}`} key={label} onClick={() => setSelectedIcon(index)} aria-pressed={selectedIcon === index}>
                  <Icon size={23} /><span>{label}</span>{selectedIcon === index && <span className="scw-choice-check"><Check size={11} /></span>}
                </button>
              ))}
            </div>
            <div className="scw-picker-label">Choisir une couleur</div>
            <div className="scw-color-grid">
              {colorChoices.map((item) => (
                <button
                  key={item.value}
                  className={`scw-color-choice ${color === item.value ? 'is-selected' : ''}`}
                  style={{ backgroundColor: item.value }}
                  onClick={() => setColor(item.value)}
                  aria-label={`Couleur ${item.name}`}
                  aria-pressed={color === item.value}
                >{color === item.value && <Check size={16} />}</button>
              ))}
              <span className="scw-color-name">{colorChoices.find((item) => item.value === color)?.name}</span>
            </div>
            <div className="scw-live-preview">
              <span className="scw-preview-label">APERÇU EN DIRECT</span>
              <div className="scw-preview-shop">
                <div className="scw-logo" style={{ backgroundColor: color }}><ShopMark size={25} /></div>
                <div className="scw-preview-copy"><strong>{name.trim() || 'Votre boutique'}</strong><span>{city.trim() || 'Ville ou commune'}</span></div>
                <ChevronRight size={18} />
              </div>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="scw-stage" key="contact">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">03 / 06 · Coordonnées</span>
              <h2>Où peut-on vous joindre&nbsp;?</h2>
              <p>Ajoutez les moyens de contact que vous souhaitez partager.</p>
            </div>
            {field('Téléphone', phone, setPhone, '+228 90 00 00 00', { type: 'tel', autoComplete: 'tel' })}
            {field('WhatsApp', whatsapp, setWhatsapp, '+228 90 00 00 00', { type: 'tel' })}
            {field('Adresse e-mail', email, setEmail, 'bonjour@votreboutique.tg', { type: 'email', autoComplete: 'email' })}
            <div className="scw-contact-note"><Phone size={17} /><span>Vos clients pourront vous contacter directement avec les coordonnées renseignées.</span></div>
          </div>
        );
      case 3:
        return (
          <div className="scw-stage" key="address">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">04 / 06 · Adresse</span>
              <h2>Aidez vos clients à vous trouver.</h2>
              <p>Votre ville est nécessaire. Le reste peut attendre.</p>
            </div>
            <div className="scw-location-card">
              <div className="scw-location-symbol"><MapPinned size={19} /></div>
              <div className="scw-location-text"><strong>Partager ma position</strong><span>Facultatif · votre accord sera demandé</span></div>
              <button className="scw-location-action" onClick={captureLocation} aria-label="Utiliser ma position"><ArrowRight size={18} /></button>
            </div>
            {locationStatus && <div className="scw-location-status" role="status">{coordinates && <CheckCircle2 size={15} />}{locationStatus}</div>}
            {field('Ville ou commune', city, (value) => { setCity(value); setError(''); }, 'Ex. Lomé')}
            <div className="scw-two-col">
              {field('Quartier', neighborhood, setNeighborhood, 'Ex. Bè-Klikamé')}
              {field('Rue et numéro', street, setStreet, 'Ex. Rue des Écoles')}
            </div>
            {field('Repère proche', landmark, setLandmark, 'Ex. près du marché')}
            <div className="scw-address-foot"><MapPin size={14} /> Vous pourrez ajuster ces informations plus tard.</div>
          </div>
        );
      case 4:
        return (
          <div className="scw-stage" key="social">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">05 / 06 · Réseaux</span>
              <h2>Faites découvrir votre univers.</h2>
              <p>Ajoutez vos réseaux sociaux pour prolonger la conversation. Tout est facultatif.</p>
            </div>
            <label className="scw-field scw-social-field">
              <span><Facebook size={16} /> Facebook <small>Facultatif</small></span>
              <input value={facebook} onChange={(event) => setFacebook(event.target.value)} placeholder="Lien de votre page" />
            </label>
            <label className="scw-field scw-social-field">
              <span><Instagram size={16} /> Instagram <small>Facultatif</small></span>
              <input value={instagram} onChange={(event) => setInstagram(event.target.value)} placeholder="@votrecompte" />
            </label>
            <label className="scw-field scw-social-field">
              <span className="scw-tiktok-glyph">♪</span> TikTok <small>Facultatif</small>
              <input value={tiktok} onChange={(event) => setTiktok(event.target.value)} placeholder="@votrecompte" />
            </label>
            <div className="scw-social-aside"><div className="scw-aside-burst">+</div><p>Pas encore de page professionnelle&nbsp;? Aucun souci, vous pourrez ajouter vos liens quand vous le voudrez.</p></div>
          </div>
        );
      default:
        return (
          <div className="scw-stage" key="review">
            <div className="scw-stage-heading">
              <span className="scw-step-kicker">06 / 06 · Récapitulatif</span>
              <h2>Un dernier regard.</h2>
              <p>Vérifiez les informations de votre boutique avant de terminer.</p>
            </div>
            <div className="scw-review-hero">
              <div className="scw-logo scw-review-logo" style={{ backgroundColor: color }}><ShopMark size={30} /></div>
              <div><span className="scw-review-eyebrow">VOTRE BOUTIQUE</span><h3>{name.trim()}</h3><p>{city.trim()}{neighborhood.trim() ? ` · ${neighborhood.trim()}` : ''}</p></div>
            </div>
            <div className="scw-review-list">
              <ReviewRow label="À propos" value={description.trim() || 'Aucune description ajoutée'} onEdit={() => setStep(0)} />
              <ReviewRow label="Contact" value={[phone, whatsapp, email].filter(Boolean).join(' · ') || 'Aucun contact ajouté'} onEdit={() => setStep(2)} />
              <ReviewRow label="Adresse" value={[street, landmark].filter(Boolean).join(', ') || 'Adresse à compléter'} onEdit={() => setStep(3)} />
              <ReviewRow label="Réseaux" value={[facebook, instagram, tiktok].filter(Boolean).join(' · ') || 'Aucun lien ajouté'} onEdit={() => setStep(4)} />
            </div>
            <div className="scw-review-note"><CheckCircle2 size={17} /><span>Votre aperçu est prêt. Vous pourrez toujours modifier vos informations.</span></div>
          </div>
        );
    }
  };

  return (
    <main className="scw-shell">
      <style>{`
        .scw-shell{--forest:#183b30;--forest-deep:#102c24;--leaf:#b9f36a;--paper:#f5f6ee;--ink:#19372e;--muted:#75847b;--line:#e2e7dc;--coral:#ed8068;--gold:#edbd58;min-height:100dvh;background:var(--paper);color:var(--ink);font-family:"DM Sans", "Avenir Next", "Segoe UI", sans-serif;padding-bottom:106px;position:relative;overflow:hidden}
        .scw-shell:before{content:"";position:absolute;z-index:0;pointer-events:none;left:-70px;top:130px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,#dfeecb 0%,rgba(223,238,203,0) 72%);opacity:.6}
        .scw-shell *{box-sizing:border-box}
        .scw-topbar{height:66px;padding:0 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(24,59,48,.08);background:rgba(250,251,245,.88);position:sticky;top:0;z-index:5;backdrop-filter:blur(12px)}
        .scw-brand{display:flex;align-items:center;gap:9px;font-size:18px;letter-spacing:-.8px;font-weight:950;color:var(--forest)}
        .scw-brand-mark{width:28px;height:28px;display:grid;place-items:center;border-radius:9px;background:var(--leaf);transform:rotate(-7deg)}
        .scw-brand-mark svg{transform:rotate(7deg)}
        .scw-help{width:36px;height:36px;border:1px solid var(--line);background:#fff;border-radius:50%;display:grid;place-items:center;color:var(--forest)}
        .scw-progress-wrap{max-width:660px;margin:0 auto;padding:20px 22px 16px;position:relative;z-index:1}
        .scw-progress-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
        .scw-progress-label{font-size:11px;font-weight:800;color:var(--forest);letter-spacing:.02em}
        .scw-progress-count{font-size:10px;color:#819087;font-weight:700}
        .scw-progress-rail{height:5px;border-radius:8px;background:#e3e9dc;overflow:hidden}
        .scw-progress-fill{height:100%;border-radius:8px;background:var(--forest);transition:width .5s cubic-bezier(.2,.7,.2,1);position:relative}
        .scw-progress-fill:after{content:"";position:absolute;right:0;top:0;width:24px;height:100%;background:var(--leaf);border-radius:4px}
        .scw-progress-steps{display:flex;justify-content:space-between;margin-top:9px}
        .scw-progress-steps span{width:7px;height:7px;border-radius:50%;background:#d8ded4;transition:transform .3s ease,background .3s ease}
        .scw-progress-steps span.done{background:#a6d957}
        .scw-progress-steps span.active{background:var(--forest);transform:scale(1.45)}
        .scw-layout{position:relative;z-index:1;max-width:1000px;margin:4px auto 0;padding:0 16px;display:grid;grid-template-columns:minmax(280px, .82fr) minmax(0,1.18fr);gap:22px;align-items:start}
        .scw-side{padding:26px 10px 20px 22px;position:sticky;top:88px}
        .scw-side-stamp{display:inline-flex;align-items:center;gap:7px;border-radius:30px;padding:7px 11px;background:#e6f2d6;color:#45653e;font-size:10px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
        .scw-side-stamp i{width:7px;height:7px;background:#6caa43;border-radius:50%}
        .scw-side h1{font-family:Georgia,"Times New Roman",serif;font-weight:500;font-size:clamp(34px,4vw,51px);letter-spacing:-1.8px;line-height:1.02;margin:22px 0 13px;color:var(--forest)}
        .scw-side h1 em{font-style:italic;color:#71914b}
        .scw-side-copy{max-width:290px;color:#718077;font-size:13px;line-height:1.7;margin:0}
        .scw-side-art{height:174px;max-width:300px;position:relative;margin:27px 0 18px;border-radius:22px;overflow:hidden;background:#e8efd9}
        .scw-sun{position:absolute;width:93px;height:93px;background:#f1c46a;border-radius:50%;top:19px;right:28px}
        .scw-hill{position:absolute;bottom:-25px;left:-18px;width:210px;height:126px;border-radius:50% 50% 0 0;background:#8da866;transform:rotate(-10deg)}
        .scw-hill-two{position:absolute;bottom:-42px;right:-17px;width:211px;height:138px;border-radius:50% 50% 0 0;background:#315b43;transform:rotate(10deg)}
        .scw-art-shop{position:absolute;z-index:1;left:105px;bottom:27px;width:73px;height:80px;border-radius:13px 13px 5px 5px;background:#f4ebd6;box-shadow:8px 8px 0 rgba(24,59,48,.13);display:flex;align-items:center;justify-content:center;color:var(--forest)}
        .scw-art-awning{position:absolute;top:-11px;left:-5px;width:83px;height:26px;border-radius:9px;background:repeating-linear-gradient(90deg,#e47b64 0 17px,#f5e8d1 17px 33px);transform:skewY(-3deg)}
        .scw-side-caption{display:flex;align-items:center;gap:8px;color:#708075;font-size:10px;font-weight:700}
        .scw-side-caption svg{color:#839958}
        .scw-card{min-width:0;border-radius:25px;border:1px solid rgba(40,74,51,.09);background:#fff;box-shadow:0 17px 46px rgba(41,65,40,.08);overflow:hidden;animation:scw-arrive .4s ease both}
        .scw-card-top{padding:17px 22px;border-bottom:1px solid #eef0e9;display:flex;justify-content:space-between;align-items:center}
        .scw-card-brand{font-size:12px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:#385846;display:flex;align-items:center;gap:8px}
        .scw-card-brand svg{color:#82a353}
        .scw-draft-tag{font-size:9px;font-weight:800;color:#89938a;background:#f2f4ef;border-radius:20px;padding:6px 9px}
        .scw-stage{padding:25px 24px 24px;animation:scw-stage-in .32s ease both}
        .scw-stage-heading{margin-bottom:23px}
        .scw-step-kicker{font-size:9px;text-transform:uppercase;color:#83a249;font-weight:900;letter-spacing:.13em}
        .scw-stage-heading h2{font-family:Georgia,"Times New Roman",serif;font-size:clamp(24px,3vw,32px);font-weight:500;letter-spacing:-.6px;line-height:1.13;margin:9px 0 8px;color:var(--forest)}
        .scw-stage-heading p{color:#7b887f;font-size:12px;line-height:1.6;margin:0;max-width:420px}
        .scw-field{display:grid;gap:8px;margin:0 0 16px;position:relative;color:var(--forest);font-size:11px;font-weight:800}
        .scw-field>span{display:flex;align-items:center;gap:6px}
        .scw-field small{color:#9aa39a;font-weight:600;font-size:10px}
        .scw-field input,.scw-field textarea{width:100%;border:1px solid #dfe5db;background:#fbfcf9;border-radius:13px;padding:13px 14px;color:var(--forest);font:500 13px "DM Sans","Avenir Next","Segoe UI",sans-serif;outline:none;transition:border-color .2s,box-shadow .2s,background .2s}
        .scw-field input{height:47px}
        .scw-field textarea{resize:vertical;min-height:105px;line-height:1.5}
        .scw-field input:focus,.scw-field textarea:focus{border-color:#86a95a;box-shadow:0 0 0 3px rgba(185,243,106,.28);background:#fff}
        .scw-field input::placeholder,.scw-field textarea::placeholder{color:#a3aba4;font-weight:450}
        .scw-field em{position:absolute;right:10px;bottom:10px;font-size:9px;color:#97a198;font-style:normal}
        .scw-tip{display:flex;gap:10px;align-items:flex-start;margin-top:4px;padding:12px 13px;border-radius:13px;background:#f4f7ed;color:#79866c;font-size:10px;line-height:1.5}
        .scw-tip-icon{color:#769346;flex:0 0 auto}
        .scw-picker-label{font-size:10px;font-weight:900;color:#506253;margin:16px 0 10px}
        .scw-icon-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
        .scw-icon-choice{position:relative;min-height:72px;border:1px solid #e4e8df;background:#fbfcf9;border-radius:13px;color:#718077;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6px;font-size:9px;font-weight:700;transition:transform .2s,border-color .2s,background .2s,color .2s}
        .scw-icon-choice:hover{transform:translateY(-2px);border-color:#9cbb73}
        .scw-icon-choice.is-selected{background:var(--forest);color:#d6f4a2;border-color:var(--forest);box-shadow:0 5px 12px rgba(24,59,48,.15)}
        .scw-choice-check{position:absolute;right:5px;top:5px;width:15px;height:15px;border-radius:50%;background:var(--leaf);color:var(--forest);display:grid;place-items:center}
        .scw-color-grid{display:flex;align-items:center;gap:10px;min-height:35px}
        .scw-color-choice{width:30px;height:30px;border:2px solid transparent;border-radius:10px;color:var(--forest);display:grid;place-items:center;transition:transform .2s,border-color .2s}
        .scw-color-choice.is-selected{border-color:var(--forest);transform:scale(1.12)}
        .scw-color-name{font-size:10px;color:#77837a;margin-left:1px}
        .scw-live-preview{margin-top:20px;padding:12px 14px;border-radius:15px;background:#f5f7f1;border:1px solid #edf0e8}
        .scw-preview-label{font-size:8px;letter-spacing:.12em;font-weight:900;color:#879382}
        .scw-preview-shop{display:flex;align-items:center;gap:11px;margin-top:9px}
        .scw-logo{width:46px;height:46px;flex:0 0 auto;border-radius:15px;display:grid;place-items:center;color:#203b2d;box-shadow:inset 0 -3px 0 rgba(20,43,30,.08)}
        .scw-preview-copy{display:grid;gap:3px;min-width:0;flex:1}
        .scw-preview-copy strong{font-size:13px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
        .scw-preview-copy span{font-size:10px;color:#829087}
        .scw-preview-shop>svg{color:#a2aca2}
        .scw-contact-note{display:flex;align-items:flex-start;gap:10px;border-radius:13px;padding:13px;background:#f3f6ee;color:#788477;font-size:10px;line-height:1.5;margin-top:6px}
        .scw-contact-note svg{flex:0 0 auto;color:#83a24e}
        .scw-location-card{display:flex;align-items:center;gap:10px;padding:11px;border:1px solid #e5eadf;background:#f7f9f3;border-radius:15px;margin-bottom:17px}
        .scw-location-symbol{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:#e8f1db;color:#648544}
        .scw-location-text{flex:1;display:grid;gap:3px}
        .scw-location-text strong{font-size:10px;color:var(--forest)}
        .scw-location-text span{font-size:9px;color:#879187}
        .scw-location-action{width:32px;height:32px;border:0;border-radius:10px;background:var(--forest);color:var(--leaf);display:grid;place-items:center}
        .scw-location-status{display:flex;align-items:center;gap:6px;color:#647a54;font-size:10px;margin:-8px 0 13px}
        .scw-two-col{display:grid;grid-template-columns:1fr 1.2fr;gap:11px}
        .scw-address-foot{display:flex;align-items:center;gap:6px;color:#87938a;font-size:9px;margin-top:0}
        .scw-social-field>span{gap:7px}
        .scw-social-field>span svg{color:#78974b}
        .scw-tiktok-glyph{width:16px;height:16px;display:inline-grid;place-items:center;border-radius:5px;background:#213d31;color:#dcf3aa;font-size:12px}
        .scw-social-aside{display:flex;gap:12px;align-items:center;padding:13px 14px;background:#fbf4e6;border-radius:14px;margin-top:4px}
        .scw-aside-burst{width:29px;height:29px;display:grid;place-items:center;border-radius:50%;background:#f1cc7b;color:#6e5c2f;font-size:20px;font-weight:500}
        .scw-social-aside p{margin:0;color:#887951;font-size:10px;line-height:1.5}
        .scw-review-hero{display:flex;align-items:center;gap:13px;padding:16px;border-radius:17px;background:#f3f6ed;margin-bottom:18px}
        .scw-review-logo{width:54px;height:54px;border-radius:17px}
        .scw-review-eyebrow{font-size:8px;letter-spacing:.12em;color:#8b9881;font-weight:900}
        .scw-review-hero h3{font-family:Georgia,"Times New Roman",serif;font-size:20px;font-weight:500;margin:4px 0;color:var(--forest)}
        .scw-review-hero p{font-size:10px;color:#7e8a7f;margin:0}
        .scw-review-list{border-top:1px solid #edf0e9}
        .scw-review-row{display:flex;align-items:center;gap:12px;padding:13px 2px;border-bottom:1px solid #edf0e9}
        .scw-review-row-main{flex:1;min-width:0;display:grid;gap:4px}
        .scw-review-row-main strong{font-size:10px;color:#48604d}
        .scw-review-row-main span{font-size:10px;color:#8a958c;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
        .scw-edit{border:0;background:transparent;color:#71914b;font-size:10px;font-weight:800;padding:8px}
        .scw-review-note{display:flex;gap:8px;align-items:center;padding:12px;margin-top:15px;border-radius:12px;background:#f5f8ef;color:#70805e;font-size:10px;line-height:1.4}
        .scw-review-note svg{flex:0 0 auto;color:#7d9c4f}
        .scw-error{margin:0 24px 12px;padding:10px 12px;border-radius:11px;background:#fff0eb;color:#a54737;font-size:11px;font-weight:700;animation:scw-arrive .2s ease both}
        .scw-controls{display:flex;gap:10px;padding:14px 22px 18px;border-top:1px solid #eef0e9;background:#fff}
        .scw-button{height:47px;border:0;border-radius:13px;padding:0 17px;display:flex;align-items:center;justify-content:center;gap:9px;font:800 11px "DM Sans","Avenir Next","Segoe UI",sans-serif;transition:transform .2s,background .2s,box-shadow .2s}
        .scw-button:active{transform:scale(.98)}
        .scw-secondary{color:#506354;background:#f3f5ef}
        .scw-primary{flex:1;color:#e5f6c9;background:var(--forest);box-shadow:0 5px 12px rgba(24,59,48,.15)}
        .scw-primary:hover{background:#244f3d;box-shadow:0 7px 16px rgba(24,59,48,.19)}
        .scw-confirm{color:#253c2d;background:var(--leaf)}
        .scw-controls .scw-secondary{width:105px}
        .scw-success{padding:44px 26px 30px;text-align:center;animation:scw-stage-in .4s ease both}
        .scw-success-mark{width:68px;height:68px;margin:0 auto 18px;display:grid;place-items:center;border-radius:24px;background:#e8f4d8;color:#527741;transform:rotate(-6deg)}
        .scw-eyebrow{font-size:9px;text-transform:uppercase;color:#7e9a4e;font-weight:900;letter-spacing:.15em;margin:0}
        .scw-success h2{font-family:Georgia,"Times New Roman",serif;font-size:30px;font-weight:500;line-height:1.1;letter-spacing:-.6px;margin:10px 0;color:var(--forest)}
        .scw-success-copy{font-size:11px;color:#7f8c81;line-height:1.6;max-width:300px;margin:0 auto 24px}
        .scw-final-card{display:flex;text-align:left;align-items:center;gap:11px;padding:12px;border:1px solid #e6eadf;border-radius:16px;margin:0 auto 18px;max-width:390px}
        .scw-final-card div:nth-child(2){flex:1;display:grid;gap:4px}
        .scw-final-card strong{font-size:12px}
        .scw-final-card span{font-size:10px;color:#839087}
        .scw-final-card>svg{color:#73924b}
        .scw-wide{width:100%;max-width:390px}
        .scw-bottom-note{text-align:center;padding:10px 16px 12px;color:#99a198;font-size:9px}
        .scw-bottom-note span{color:#778675;font-weight:700}
        @keyframes scw-stage-in{from{opacity:0;transform:translateY(9px)}to{opacity:1;transform:translateY(0)}}
        @keyframes scw-arrive{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        @media(max-width:720px){
          .scw-shell{padding-bottom:98px}
          .scw-topbar{height:58px;padding:0 17px}
          .scw-progress-wrap{padding:15px 19px 12px}
          .scw-progress-steps{margin-top:8px}
          .scw-layout{display:block;padding:0 12px;margin-top:0;max-width:520px}
          .scw-side{display:none}
          .scw-card{border-radius:21px}
          .scw-card-top{padding:14px 17px}
          .scw-stage{padding:23px 18px 20px}
          .scw-stage-heading{margin-bottom:19px}
          .scw-stage-heading h2{font-size:27px}
          .scw-icon-grid{gap:6px}
          .scw-icon-choice{min-height:68px;font-size:8px;border-radius:11px}
          .scw-controls{position:fixed;bottom:0;left:0;right:0;z-index:6;padding:11px 16px calc(11px + env(safe-area-inset-bottom));box-shadow:0 -7px 22px rgba(42,61,39,.07)}
          .scw-controls .scw-secondary{width:94px}
          .scw-button{height:48px}
          .scw-bottom-note{padding-top:8px}
        }
        @media(max-width:380px){
          .scw-icon-choice{min-height:63px}
          .scw-icon-choice svg{width:20px}
          .scw-two-col{grid-template-columns:1fr}
          .scw-stage{padding-left:15px;padding-right:15px}
          .scw-controls{padding-left:12px;padding-right:12px}
        }
        @media(prefers-reduced-motion:reduce){.scw-shell *{scroll-behavior:auto!important;transition:none!important;animation-duration:.01ms!important;animation-iteration-count:1!important}}
      `}</style>
      <header className="scw-topbar">
        <div className="scw-brand"><span className="scw-brand-mark"><Store size={16} /></span>TEKO</div>
        <button className="scw-help" aria-label="Fermer cette maquette" onClick={() => { setStep(0); setError(''); }}><X size={17} /></button>
      </header>
      <div className="scw-progress-wrap">
        <div className="scw-progress-top"><span className="scw-progress-label">{stages[step].title}</span><span className="scw-progress-count">{String(step + 1).padStart(2, '0')} <span>/</span> 06</span></div>
        <div className="scw-progress-rail"><div className="scw-progress-fill" style={{ width: `${progress}%` }} /></div>
        <div className="scw-progress-steps">{stages.map((stage, index) => <span key={stage.title} className={index === step ? 'active' : index < step ? 'done' : ''} />)}</div>
      </div>
      <div className="scw-layout">
        <aside className="scw-side">
          <span className="scw-side-stamp"><i /> Le commerce, à votre image</span>
          <h1>Votre savoir-faire.<br /><em>Votre boutique.</em></h1>
          <p className="scw-side-copy">Un espace à vous pour faire découvrir ce que vous créez, ici au Togo.</p>
          <div className="scw-side-art" aria-hidden="true">
            <span className="scw-sun" /><span className="scw-hill" /><span className="scw-hill-two" />
            <div className="scw-art-shop"><span className="scw-art-awning" /><Store size={25} /></div>
          </div>
          <div className="scw-side-caption"><MapPin size={14} /> Des boutiques d’ici, pour les gens d’ici.</div>
        </aside>
        <section className="scw-card" aria-label="Création de boutique">
          <div className="scw-card-top"><span className="scw-card-brand"><Store size={15} /> Créer ma boutique</span><span className="scw-draft-tag">{stages[step].hint}</span></div>
          {renderStage()}
          {!!error && <div className="scw-error" role="alert">{error}</div>}
          {!confirmed && <div className="scw-controls">
            {step > 0 && <button className="scw-button scw-secondary" onClick={back}><ArrowLeft size={15} /> Retour</button>}
            {step < stages.length - 1
              ? <button className="scw-button scw-primary" onClick={next}>Continuer <ArrowRight size={16} /></button>
              : <button className="scw-button scw-primary scw-confirm" onClick={finish}>Confirmer ma boutique <Check size={16} /></button>}
          </div>}
        </section>
      </div>
      <div className="scw-bottom-note">Une boutique claire, <span>une belle première impression.</span></div>
    </main>
  );
}

function ReviewRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return <div className="scw-review-row"><div className="scw-review-row-main"><strong>{label}</strong><span>{value}</span></div><button className="scw-edit" onClick={onEdit}>Modifier</button></div>;
}
