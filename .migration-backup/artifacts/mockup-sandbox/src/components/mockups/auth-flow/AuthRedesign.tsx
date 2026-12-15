import React, { useState } from 'react';
import './_group.css';

const colors = {
  forest: '#19352B',
  forestSoft: '#294B3D',
  lime: '#B9F36A',
  paper: '#F7F8F3',
  white: '#FFFFFF',
  ink: '#20352D',
  muted: '#718078',
  line: '#E4E8DF',
  error: '#B63F42',
};

const iconGlyphs: Record<string, number> = {
  'arrow-back': 61735,
  'arrow-forward': 61747,
  'bag-handle-outline': 61791,
  'call-outline': 61913,
  'eye-off-outline': 62184,
  'eye-outline': 62186,
  'lock-closed-outline': 62408,
  'logo-google': 62453,
  'person-outline': 62636,
  'radio-button-off': 62720,
  'radio-button-on': 62723,
  'storefront-outline': 62888,
};

function Icon({ name, size = 20, color = 'currentColor' }: { name: string; size?: number; color?: string }) {
  return <span aria-hidden="true" className="ar-icon" style={{ fontSize: size, color }}>{String.fromCodePoint(iconGlyphs[name] || 61735)}</span>;
}

function Field({
  icon,
  secure,
  type = 'text',
  ...props
}: {
  icon: string;
  secure?: boolean;
  type?: string;
  placeholder: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}) {
  const [hidden, setHidden] = useState(Boolean(secure));
  return (
    <label className="ar-field">
      <Icon name={icon} size={19} color={colors.muted} />
      <input {...props} type={secure ? (hidden ? 'password' : 'text') : type} />
      {secure && (
        <button
          className="ar-eye"
          type="button"
          aria-label={hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
          onClick={() => setHidden(!hidden)}
        >
          <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.muted} />
        </button>
      )}
    </label>
  );
}

function Button({
  children,
  onClick,
  type = 'button',
  light = false,
  icon,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  light?: boolean;
  icon?: string;
}) {
  return (
    <button className={`ar-primary ${light ? 'ar-primary-light' : ''}`} onClick={onClick} type={type}>
      {icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
    </button>
  );
}

function Divider() {
  return <div className="ar-divider"><span />ou<span /></div>;
}

const accounts = [
  ['Kossi Mensah', 'kossi.mensah@gmail.com'],
  ['Afi Koffi', 'afi.koffi@gmail.com'],
];

function GoogleButton({ onPick }: { onPick: (name: string, email: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="ar-google" type="button" onClick={() => setOpen(true)}>
        <Icon name="logo-google" size={19} color={colors.ink} />
        <span>Continuer avec Google</span>
      </button>
      {open && (
        <div className="ar-scrim" role="presentation" onClick={() => setOpen(false)}>
          <section className="ar-modal" role="dialog" aria-modal="true" aria-labelledby="ar-account-title" onClick={(event) => event.stopPropagation()}>
            <div className="ar-modal-grip" />
            <div className="ar-modal-kicker">CONNEXION LOCALE</div>
            <h2 id="ar-account-title">Choisir un compte</h2>
            <p className="ar-modal-note">Sélectionnez un compte local pour continuer.</p>
            {accounts.map(([name, email]) => (
              <button className="ar-account" key={email} type="button" onClick={() => { setOpen(false); onPick(name, email); }}>
                <span className="ar-avatar">{name[0]}</span>
                <span className="ar-account-copy"><b>{name}</b><small>{email}</small></span>
                <Icon name="arrow-forward" size={17} color={colors.muted} />
              </button>
            ))}
            <button className="ar-cancel" type="button" onClick={() => setOpen(false)}>Annuler</button>
          </section>
        </div>
      )}
    </>
  );
}

function Strength({ pass }: { pass: string }) {
  const score = Number(pass.length >= 6) + Number(pass.length >= 9) + Number(/[0-9]/.test(pass) && /[A-Za-z]/.test(pass));
  const label = ['', 'Faible', 'Moyen', 'Fort'][score];
  return pass ? (
    <div className="ar-strength" aria-live="polite">
      <div className="ar-strength-bars">{[1, 2, 3].map((n) => <span className={n <= score ? `ar-strength-${score}` : ''} key={n} />)}</div>
      <small>{label}</small>
    </div>
  ) : null;
}

function Shell({
  title,
  sub,
  children,
  onBack,
  eyebrow,
}: {
  title: string;
  sub: string;
  children: React.ReactNode;
  onBack: () => void;
  eyebrow: string;
}) {
  return (
    <main className="ar-screen">
      <style>{styles}</style>
      <header className="ar-header">
        <button className="ar-back" type="button" onClick={onBack} aria-label="Retour">
          <Icon name="arrow-back" size={20} color={colors.white} />
        </button>
        <div className="ar-logo-panel">
          <img src="/__mockup/images/teko-logo.png" alt="Logo TEKO" />
        </div>
        <div className="ar-tagline">La marketplace du Togo</div>
        <div className="ar-header-caption">ACHETER · VENDRE · GRANDIR</div>
      </header>
      <section className="ar-sheet">
        <div className="ar-content">
          <div className="ar-eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          <p className="ar-subtitle">{sub}</p>
          {children}
        </div>
        <div className="ar-footer-note"><span className="ar-footer-mark" />Connexion locale · aucun SMS n’est envoyé.</div>
      </section>
    </main>
  );
}

function LoginScreen({ navigate, users }: { navigate: (screen: string) => void; users: Account[] }) {
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const login = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const account = users.find((user) => user.phone === phone.trim() && user.pass === pass);
    account ? navigate('Complete') : setError('Numéro ou mot de passe incorrect.');
  };
  return (
    <Shell title="Connexion" sub="Connectez-vous à votre compte TEKO." eyebrow="RAVI DE VOUS REVOIR" onBack={() => navigate('Register')}>
      <form className="ar-form" onSubmit={login}>
        <Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setError(''); }} />
        <Field icon="lock-closed-outline" placeholder="Mot de passe" secure autoComplete="current-password" value={pass} onChange={(event) => { setPass(event.target.value); setError(''); }} />
        {error && <p className="ar-error" role="alert">{error}</p>}
        <Button type="submit">Se connecter</Button>
        <Divider />
        <GoogleButton onPick={() => navigate('Complete')} />
        <button className="ar-text-link" type="button" onClick={() => navigate('Forgot')}>Mot de passe oublié ?</button>
        <div className="ar-signup-prompt">
          <span>Vous découvrez TEKO ?</span>
          <button type="button" onClick={() => navigate('Register')}>Créer un compte</button>
        </div>
      </form>
    </Shell>
  );
}

type Account = { name: string; phone: string; pass: string; role: string };

const steps = [
  ['Qui êtes-vous ?', 'Choisissez votre rôle sur TEKO.'],
  ['Vos informations', 'Pour créer votre profil.'],
  ['Sécurisez votre compte', 'Choisissez un mot de passe.'],
  ['Bienvenue sur TEKO !', 'Votre compte est prêt.'],
];
const roles = [
  ['Client', 'bag-handle-outline', 'Acheter et suivre mes livraisons'],
  ['Vendeur', 'storefront-outline', 'Vendre mes produits en ligne'],
];

function RegisterScreen({
  navigate,
  users,
  setUsers,
}: {
  navigate: (screen: string) => void;
  users: Account[];
  setUsers: React.Dispatch<React.SetStateAction<Account[]>>;
}) {
  const [step, setStep] = useState(0);
  const [role, setRole] = useState('Client');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [error, setError] = useState('');
  const next = () => {
    setError('');
    if (step === 1 && (!name.trim() || phone.trim().length < 8)) return setError('Nom et téléphone (8 chiffres minimum) requis.');
    if (step === 2) {
      if (pass.length < 6) return setError('Mot de passe : 6 caractères minimum.');
      if (pass !== pass2) return setError('Les mots de passe ne correspondent pas.');
      if (users.some((account) => account.phone === phone.trim())) return setError('Ce numéro est déjà utilisé.');
      setUsers((current) => [...current, { name: name.trim(), phone: phone.trim(), pass, role }]);
    }
    setStep(step + 1);
  };
  return (
    <Shell
      title={steps[step][0]}
      sub={steps[step][1]}
      eyebrow={step === 3 ? 'C’EST PARTI' : `CRÉATION DE COMPTE · 0${step + 1}`}
      onBack={() => step ? setStep(step - 1) : navigate('Login')}
    >
      <div className="ar-progress-label"><span>Votre inscription</span><b>{step + 1} / 4</b></div>
      <div className="ar-progress" aria-label={`Étape ${step + 1} sur 4`}>
        {steps.map((_, index) => <span key={index} className={index <= step ? 'active' : ''} />)}
      </div>
      {step === 0 && <div className="ar-role-list">{roles.map(([value, icon, description]) => (
        <button className={`ar-role ${role === value ? 'selected' : ''}`} key={value} type="button" onClick={() => setRole(value)}>
          <span className="ar-role-icon"><Icon name={icon} size={21} /></span>
          <span className="ar-role-copy"><b>{value}</b><small>{description}</small></span>
          <Icon name={role === value ? 'radio-button-on' : 'radio-button-off'} size={21} color={role === value ? colors.lime : colors.muted} />
        </button>
      ))}</div>}
      {step === 1 && (
        <div className="ar-form">
          <Field icon="person-outline" placeholder="Nom complet" autoComplete="name" value={name} onChange={(event) => { setName(event.target.value); setError(''); }} />
          <Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setError(''); }} />
        </div>
      )}
      {step === 2 && (
        <div className="ar-form">
          <Field icon="lock-closed-outline" placeholder="Mot de passe" secure autoComplete="new-password" value={pass} onChange={(event) => { setPass(event.target.value); setError(''); }} />
          <Strength pass={pass} />
          <Field icon="lock-closed-outline" placeholder="Confirmer le mot de passe" secure autoComplete="new-password" value={pass2} onChange={(event) => { setPass2(event.target.value); setError(''); }} />
        </div>
      )}
      {step === 3 && (
        <div className="ar-welcome">
          <span className="ar-welcome-check">✓</span>
          <p>{role === 'Vendeur' ? 'Prochaine étape : soumettre votre vérification KYC puis créer votre boutique.' : 'Découvrez les produits des vendeurs togolais.'}</p>
        </div>
      )}
      {error && <p className="ar-error" role="alert">{error}</p>}
      {step < 3 ? (
        <div className="ar-button-row">
          {step > 0 && <Button light onClick={() => { setError(''); setStep(step - 1); }}>Retour</Button>}
          <Button onClick={next}>{step === 2 ? 'Créer mon compte' : 'Continuer'}</Button>
        </div>
      ) : (
        <Button icon="arrow-forward" onClick={() => navigate('Complete')}>{role === 'Vendeur' ? 'Commencer ma vérification' : 'Accéder à TEKO'}</Button>
      )}
      {step === 0 && <><Divider /><GoogleButton onPick={() => navigate('Complete')} /></>}
    </Shell>
  );
}

function ForgotScreen({
  navigate,
  users,
  setUsers,
}: {
  navigate: (screen: string) => void;
  users: Account[];
  setUsers: React.Dispatch<React.SetStateAction<Account[]>>;
}) {
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [message, setMessage] = useState('');
  const reset = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pass.length < 6) return setMessage('Mot de passe trop court.');
    if (!users.some((user) => user.phone === phone.trim())) return setMessage('Numéro inconnu.');
    setUsers((current) => current.map((user) => user.phone === phone.trim() ? { ...user, pass } : user));
    navigate('Login');
  };
  return (
    <Shell title="Mot de passe oublié" sub="Saisissez votre numéro et choisissez un nouveau mot de passe." eyebrow="RÉCUPÉRATION DU COMPTE" onBack={() => navigate('Login')}>
      <form className="ar-form" onSubmit={reset}>
        <Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setMessage(''); }} />
        <Field icon="lock-closed-outline" placeholder="Nouveau mot de passe (6 caractères min.)" secure autoComplete="new-password" value={pass} onChange={(event) => { setPass(event.target.value); setMessage(''); }} />
        {message && <p className="ar-error" role="alert">{message}</p>}
        <Button type="submit">Réinitialiser</Button>
        <button className="ar-text-link" type="button" onClick={() => navigate('Login')}>Retour à la connexion</button>
      </form>
    </Shell>
  );
}

export function AuthRedesign() {
  const [screen, setScreen] = useState('Login');
  const [users, setUsers] = useState<Account[]>([{ name: 'Client TEKO', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  if (screen === 'Complete') {
    return (
      <main className="ar-complete">
        <style>{styles}</style>
        <div className="ar-complete-brand"><span>TEKO</span><i /></div>
        <div className="ar-complete-icon">✓</div>
        <div className="ar-eyebrow">PARCOURS TERMINÉ</div>
        <h1>Bienvenue chez vous.</h1>
        <p>L’authentification de cet aperçu utilise des données locales, sans envoi de SMS ni stockage en ligne.</p>
        <Button onClick={() => setScreen('Login')}>Revenir à la connexion</Button>
      </main>
    );
  }
  if (screen === 'Register') return <RegisterScreen navigate={setScreen} users={users} setUsers={setUsers} />;
  if (screen === 'Forgot') return <ForgotScreen navigate={setScreen} users={users} setUsers={setUsers} />;
  return <LoginScreen navigate={setScreen} users={users} />;
}

const styles = `
  .ar-screen, .ar-complete {
    --ar-forest: #19352B;
    --ar-lime: #B9F36A;
    --ar-paper: #F7F8F3;
    width: 100%;
    min-height: 100dvh;
    color: #20352D;
    background: var(--ar-forest);
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .ar-screen { display: flex; flex-direction: column; }
  .ar-icon { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; font-family: "TEKO-Ionicons", sans-serif; font-weight: 400; line-height: 1; }
  .ar-header {
    position: relative;
    height: 205px;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 25px 20px 24px;
    color: #fff;
    overflow: hidden;
  }
  .ar-header::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -1px;
    width: 54px;
    height: 3px;
    border-radius: 4px;
    transform: translateX(-50%);
    background: rgba(185,243,106,.66);
  }
  .ar-back {
    position: absolute;
    top: 27px;
    left: 18px;
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border: 1px solid rgba(255,255,255,.13);
    border-radius: 13px;
    color: #fff;
    background: rgba(255,255,255,.08);
    cursor: pointer;
    transition: background .18s ease, transform .18s ease;
  }
  .ar-back:hover { background: rgba(255,255,255,.15); transform: translateX(-2px); }
  .ar-logo-panel { width: 230px; height: 106px; display: flex; align-items: center; justify-content: center; margin-top: 2px; padding: 8px; border-radius: 18px; background: #fff; }
  .ar-logo-panel img { width: 100%; height: 100%; object-fit: contain; }
  .ar-tagline { margin-top: 7px; font-size: 13px; color: rgba(255,255,255,.85); letter-spacing: .01em; }
  .ar-header-caption { margin-top: 24px; font-size: 9px; font-weight: 700; letter-spacing: .19em; color: #A5B6AB; }
  .ar-sheet {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    border-radius: 25px 25px 0 0;
    background: var(--ar-paper);
    scrollbar-width: thin;
    -webkit-overflow-scrolling: touch;
  }
  .ar-content { width: 100%; max-width: 520px; margin: 0 auto; padding: 24px 22px 18px; display: flex; flex-direction: column; gap: 11px; }
  .ar-eyebrow { color: #718078; font-size: 9px; font-weight: 800; letter-spacing: .16em; line-height: 1.3; }
  .ar-content h1, .ar-complete h1 { margin: 0; color: #19352B; font-size: 27px; font-weight: 830; letter-spacing: -.045em; line-height: 1.13; }
  .ar-subtitle { margin: -3px 0 5px; color: #718078; font-size: 13px; line-height: 1.55; }
  .ar-form { display: flex; flex-direction: column; gap: 11px; }
  .ar-field {
    width: 100%;
    min-height: 53px;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 0 14px;
    border: 1px solid #E1E6DD;
    border-radius: 13px;
    background: #fff;
    transition: border-color .16s ease, box-shadow .16s ease;
  }
  .ar-field:focus-within { border-color: #688B70; box-shadow: 0 0 0 3px rgba(41,75,61,.08); }
  .ar-field input { min-width: 0; flex: 1; height: 48px; border: 0; outline: 0; background: transparent; color: #20352D; font: inherit; font-size: 14px; }
  .ar-field input::placeholder { color: #89938C; opacity: 1; }
  .ar-eye { display: inline-grid; place-items: center; padding: 5px; border: 0; background: transparent; cursor: pointer; }
  .ar-primary {
    width: 100%;
    min-height: 51px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 0 17px;
    border: 0;
    border-radius: 13px;
    color: #B9F36A;
    background: #19352B;
    box-shadow: 0 5px 12px rgba(25,53,43,.12);
    font: inherit;
    font-size: 14px;
    font-weight: 750;
    cursor: pointer;
    transition: transform .18s ease, background .18s ease, box-shadow .18s ease;
  }
  .ar-primary:hover { background: #244537; box-shadow: 0 7px 15px rgba(25,53,43,.17); transform: translateY(-1px); }
  .ar-primary:active { transform: translateY(0); }
  .ar-primary-light { color: #19352B; background: #E8F0DF; box-shadow: none; }
  .ar-primary-light:hover { color: #19352B; background: #DDEACF; box-shadow: none; }
  .ar-divider { display: flex; align-items: center; gap: 10px; color: #818C84; font-size: 12px; }
  .ar-divider span { height: 1px; flex: 1; background: #E1E6DD; }
  .ar-google {
    width: 100%;
    min-height: 49px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border: 1px solid #DEE4DB;
    border-radius: 13px;
    color: #20352D;
    background: #fff;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: border-color .18s ease, background .18s ease;
  }
  .ar-google:hover { border-color: #AAB9AA; background: #FCFDFB; }
  .ar-text-link, .ar-cancel {
    min-height: 29px;
    border: 0;
    color: #294B3D;
    background: transparent;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  .ar-text-link { align-self: center; margin-top: -2px; }
  .ar-signup-prompt { display: flex; align-items: center; justify-content: center; gap: 5px; padding: 8px 0 2px; color: #718078; font-size: 12px; }
  .ar-signup-prompt button { padding: 4px 2px; border: 0; color: #19352B; background: transparent; font: inherit; font-weight: 800; cursor: pointer; }
  .ar-error { margin: -1px 0 0; padding: 9px 11px; border-radius: 9px; color: #9B3539; background: #F8E9E6; font-size: 12px; line-height: 1.4; }
  .ar-footer-note { display: flex; align-items: center; justify-content: center; gap: 7px; padding: 8px 15px 15px; color: #869188; font-size: 10px; letter-spacing: .01em; }
  .ar-footer-mark { width: 6px; height: 6px; border-radius: 50%; background: #8FAE83; }
  .ar-progress-label { display: flex; justify-content: space-between; color: #718078; font-size: 11px; }
  .ar-progress-label b { color: #294B3D; font-size: 11px; }
  .ar-progress { display: flex; gap: 5px; margin: -5px 0 5px; }
  .ar-progress span, .ar-strength-bars span { height: 4px; flex: 1; border-radius: 8px; background: #E1E6DD; }
  .ar-progress span.active { background: #294B3D; }
  .ar-role-list { display: flex; flex-direction: column; gap: 9px; }
  .ar-role {
    min-height: 68px;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
    border: 1px solid #E1E6DD;
    border-radius: 14px;
    color: #20352D;
    background: #fff;
    text-align: left;
    cursor: pointer;
    transition: border-color .18s ease, background .18s ease, transform .18s ease;
  }
  .ar-role:hover { transform: translateY(-1px); }
  .ar-role.selected { border-color: #294B3D; color: #fff; background: #19352B; }
  .ar-role-icon { width: 41px; height: 41px; display: grid; place-items: center; flex: 0 0 auto; border-radius: 12px; color: #294B3D; background: #F0F3EC; }
  .ar-role.selected .ar-role-icon { color: #19352B; background: #B9F36A; }
  .ar-role-copy, .ar-account-copy { flex: 1; display: flex; flex-direction: column; gap: 4px; }
  .ar-role-copy b { font-size: 14px; }
  .ar-role-copy small { color: #718078; font-size: 11px; }
  .ar-role.selected .ar-role-copy small { color: #CBD7CE; }
  .ar-button-row { display: flex; gap: 9px; }
  .ar-button-row > .ar-primary { flex: 1; }
  .ar-strength { display: flex; align-items: center; gap: 7px; margin-top: -4px; }
  .ar-strength-bars { display: flex; flex: 1; gap: 5px; }
  .ar-strength-bars .ar-strength-1 { background: #C35A54; }
  .ar-strength-bars .ar-strength-2 { background: #D5A34D; }
  .ar-strength-bars .ar-strength-3 { background: #87A75D; }
  .ar-strength small { min-width: 42px; color: #718078; font-size: 10px; }
  .ar-welcome { display: flex; flex-direction: column; align-items: center; gap: 11px; padding: 17px 12px 10px; text-align: center; }
  .ar-welcome-check, .ar-complete-icon { width: 56px; height: 56px; display: grid; place-items: center; border: 1px solid #D6E5C7; border-radius: 18px; color: #294B3D; background: #EAF2E1; font-size: 25px; font-weight: 800; }
  .ar-welcome p { max-width: 300px; margin: 0; color: #718078; font-size: 13px; line-height: 1.55; }
  .ar-scrim { position: fixed; inset: 0; z-index: 30; display: flex; align-items: flex-end; justify-content: center; background: rgba(12,26,20,.48); animation: ar-fade .18s ease both; }
  .ar-modal { width: 100%; max-width: 520px; padding: 12px 22px max(22px, env(safe-area-inset-bottom)); border-radius: 23px 23px 0 0; background: #F7F8F3; animation: ar-rise .22s ease both; }
  .ar-modal-grip { width: 38px; height: 4px; margin: 0 auto 18px; border-radius: 9px; background: #D3D9D0; }
  .ar-modal-kicker { margin-bottom: 6px; color: #718078; font-size: 9px; font-weight: 800; letter-spacing: .16em; }
  .ar-modal h2 { margin: 0; color: #19352B; font-size: 20px; letter-spacing: -.03em; }
  .ar-modal-note { margin: 5px 0 10px; color: #718078; font-size: 12px; }
  .ar-account { width: 100%; display: flex; align-items: center; gap: 11px; padding: 11px 0; border: 0; border-bottom: 1px solid #E4E8DF; color: #20352D; background: transparent; text-align: left; cursor: pointer; }
  .ar-account-copy b { font-size: 13px; }
  .ar-account-copy small { color: #718078; font-size: 11px; }
  .ar-avatar { width: 39px; height: 39px; display: grid; place-items: center; border-radius: 13px; color: #19352B; background: #DDECCB; font-size: 14px; font-weight: 800; }
  .ar-cancel { width: 100%; margin-top: 8px; min-height: 42px; }
  .ar-complete { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 32px 24px; color: #20352D; background: #F7F8F3; text-align: center; }
  .ar-complete-brand { position: absolute; top: 27px; display: flex; align-items: flex-start; gap: 5px; color: #19352B; font-size: 25px; font-weight: 900; letter-spacing: 2px; }
  .ar-complete-brand i { width: 5px; height: 5px; margin-top: 2px; border-radius: 50%; background: #91B06D; }
  .ar-complete-icon { width: 64px; height: 64px; border-radius: 20px; font-size: 28px; }
  .ar-complete .ar-eyebrow { margin-top: 3px; }
  .ar-complete h1 { max-width: 310px; font-size: 29px; }
  .ar-complete p { max-width: 300px; margin: -5px 0 10px; color: #718078; font-size: 13px; line-height: 1.6; }
  .ar-complete .ar-primary { max-width: 320px; }
  @keyframes ar-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes ar-rise { from { opacity: .5; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
  @media (max-width: 360px) {
    .ar-content { padding-right: 17px; padding-left: 17px; }
    .ar-content h1 { font-size: 25px; }
    .ar-header { height: 190px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ar-screen *, .ar-complete * { animation-duration: .01ms !important; transition-duration: .01ms !important; }
  }
`;
