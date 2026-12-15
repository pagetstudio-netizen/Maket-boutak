// @ts-nocheck
import React, { useState } from 'react';
import './_group.css';

const colors = {
  green: '#B9F36A',
  black: '#19352B',
  white: '#FFFFFF',
  surface: '#F4F5F7',
  muted: '#718078',
  canvas: '#F7F9FB',
  line: '#E6E2D7',
  forest: '#19352B',
};

const iconGlyphs = {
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

function Icon({ name, size = 20, color = 'currentColor' }) {
  return <span aria-hidden="true" className="teko-icon" style={{ fontSize: size, color }}>{String.fromCodePoint(iconGlyphs[name] || 61735)}</span>;
}

function Button({ children, onClick, light = false, icon, className = '' }) {
  return (
    <button className={`teko-button ${light ? 'is-light' : ''} ${className}`} onClick={onClick} type="button">
      {icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
    </button>
  );
}

function Field({ icon, secure, type = 'text', ...props }) {
  const [hidden, setHidden] = useState(!!secure);
  return (
    <label className="teko-field">
      <Icon name={icon} size={20} color={colors.muted} />
      <input {...props} type={secure ? (hidden ? 'password' : 'text') : type} />
      {secure && (
        <button className="teko-icon-button" type="button" aria-label={hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'} onClick={() => setHidden(!hidden)}>
          <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.muted} />
        </button>
      )}
    </label>
  );
}

function Wrap({ title, sub, children, onBack }) {
  return (
    <main className="teko-screen">
      <header className="teko-hero">
        <button className="teko-back" onClick={onBack} aria-label="Retour">
          <Icon name="arrow-back" size={22} color={colors.white} />
        </button>
        <div className="teko-logo">TEKO</div>
        <div className="teko-tagline">La marketplace du Togo</div>
      </header>
      <section className="teko-sheet">
        <div className="teko-content">
          <h1>{title}</h1>
          <p className="teko-subtitle">{sub}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

function Divider() {
  return <div className="teko-divider"><span />ou<span /></div>;
}

const accounts = [
  ['Kossi Mensah', 'kossi.mensah@gmail.com'],
  ['Afi Koffi', 'afi.koffi@gmail.com'],
];

function GoogleButton({ onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="teko-google" type="button" onClick={() => setOpen(true)}>
        <Icon name="logo-google" size={20} color={colors.black} />
        <span>Continuer avec Google</span>
      </button>
      {open && (
        <div className="teko-modal-scrim" onClick={() => setOpen(false)}>
          <div className="teko-modal-sheet" onClick={(event) => event.stopPropagation()}>
            <h2>Choisir un compte</h2>
            {accounts.map(([name, email]) => (
              <button className="teko-account" key={email} onClick={() => { setOpen(false); onPick(name, email); }}>
                <span className="teko-avatar">{name[0]}</span>
                <span className="teko-account-copy"><b>{name}</b><small>{email}</small></span>
              </button>
            ))}
            <button className="teko-cancel" type="button" onClick={() => setOpen(false)}>Annuler</button>
          </div>
        </div>
      )}
    </>
  );
}

function Strength({ pass }) {
  const score = Number(pass.length >= 6) + Number(pass.length >= 9) + Number(/[0-9]/.test(pass) && /[A-Za-z]/.test(pass));
  const label = ['', 'Faible', 'Moyen', 'Fort'][score];
  return pass ? (
    <div className="teko-strength">
      <div className="teko-strength-bars">{[1, 2, 3].map((n) => <span className={n <= score ? `strength-${score}` : ''} key={n} />)}</div>
      <small>{label}</small>
    </div>
  ) : null;
}

function LoginScreen({ navigate, users }) {
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const login = (event) => {
    event.preventDefault();
    const account = users.find((user) => user.phone === phone.trim() && user.pass === pass);
    account ? navigate('Complete') : setError('Numéro ou mot de passe incorrect.');
  };
  return (
    <Wrap title="Connexion" sub="Connectez-vous à votre compte TEKO." onBack={() => navigate('Register')}>
      <form className="teko-form" onSubmit={login}>
        <Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <Field icon="lock-closed-outline" placeholder="Mot de passe" secure autoComplete="current-password" value={pass} onChange={(event) => setPass(event.target.value)} />
        {error && <p className="teko-error">{error}</p>}
        <Button onClick={login}>Se connecter</Button>
        <Divider />
        <GoogleButton onPick={() => navigate('Complete')} />
        <button className="teko-link" type="button" onClick={() => navigate('Forgot')}>Mot de passe oublié ?</button>
        <button className="teko-link" type="button" onClick={() => navigate('Register')}>Pas de compte ? S'inscrire</button>
      </form>
    </Wrap>
  );
}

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

function RegisterScreen({ navigate, users, setUsers }) {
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
    <Wrap title={steps[step][0]} sub={steps[step][1]} onBack={() => step ? setStep(step - 1) : navigate('Login')}>
      <div className="teko-progress">{steps.map((_, index) => <span key={index} className={index <= step ? 'active' : ''} />)}</div>
      {step === 0 && <div className="teko-role-list">{roles.map(([value, icon, description]) => (
        <button className={`teko-role ${role === value ? 'selected' : ''}`} key={value} onClick={() => setRole(value)}>
          <span className="teko-role-icon"><Icon name={icon} size={22} /></span>
          <span className="teko-role-copy"><b>{value}</b><small>{description}</small></span>
          <Icon name={role === value ? 'radio-button-on' : 'radio-button-off'} size={22} />
        </button>
      ))}</div>}
      {step === 1 && <div className="teko-form"><Field icon="person-outline" placeholder="Nom complet" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /><Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>}
      {step === 2 && <div className="teko-form"><Field icon="lock-closed-outline" placeholder="Mot de passe" secure autoComplete="new-password" value={pass} onChange={(event) => setPass(event.target.value)} /><Strength pass={pass} /><Field icon="lock-closed-outline" placeholder="Confirmer le mot de passe" secure autoComplete="new-password" value={pass2} onChange={(event) => setPass2(event.target.value)} /></div>}
      {step === 3 && <p className="teko-complete-copy">{role === 'Vendeur' ? 'Prochaine étape : soumettre votre vérification KYC puis créer votre boutique.' : 'Découvrez les produits des vendeurs togolais.'}</p>}
      {error && <p className="teko-error">{error}</p>}
      {step < 3 ? (
        <div className="teko-button-row">
          {step > 0 && <Button light onClick={() => setStep(step - 1)}>Retour</Button>}
          <Button onClick={next}>{step === 2 ? 'Créer mon compte' : 'Continuer'}</Button>
        </div>
      ) : <Button icon="arrow-forward" onClick={() => navigate('Complete')}>{role === 'Vendeur' ? 'Commencer ma vérification' : 'Accéder à TEKO'}</Button>}
      {step === 0 && <><Divider /><GoogleButton onPick={() => navigate('Complete')} /></>}
    </Wrap>
  );
}

function ForgotScreen({ navigate, users, setUsers }) {
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [message, setMessage] = useState('');
  const reset = (event) => {
    event.preventDefault();
    if (pass.length < 6) return setMessage('Mot de passe trop court.');
    if (!users.some((user) => user.phone === phone.trim())) return setMessage('Numéro inconnu.');
    setUsers((current) => current.map((user) => user.phone === phone.trim() ? { ...user, pass } : user));
    navigate('Login');
  };
  return (
    <Wrap title="Mot de passe oublié" sub="Saisissez votre numéro et choisissez un nouveau mot de passe." onBack={() => navigate('Login')}>
      <form className="teko-form" onSubmit={reset}>
        <Field icon="call-outline" placeholder="Numéro de téléphone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <Field icon="lock-closed-outline" placeholder="Nouveau mot de passe (6 caractères min.)" secure autoComplete="new-password" value={pass} onChange={(event) => setPass(event.target.value)} />
        {message && <p className="teko-error">{message}</p>}
        <Button onClick={reset}>Réinitialiser</Button>
      </form>
    </Wrap>
  );
}

export function Current() {
  const [screen, setScreen] = useState('Login');
  const [users, setUsers] = useState([{ name: 'Client TEKO', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  if (screen === 'Complete') {
    return <main className="teko-complete"><h1>Parcours terminé</h1><p>L’authentification de cet aperçu utilise des données locales.</p><Button onClick={() => setScreen('Login')}>Revenir à la connexion</Button></main>;
  }
  if (screen === 'Register') return <RegisterScreen navigate={setScreen} users={users} setUsers={setUsers} />;
  if (screen === 'Forgot') return <ForgotScreen navigate={setScreen} users={users} setUsers={setUsers} />;
  return <LoginScreen navigate={setScreen} users={users} />;
}
