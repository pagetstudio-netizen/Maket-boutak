import React, { useState } from "react";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Info,
  Languages,
  LockKeyhole,
  LogOut,
  Mail,
  PencilLine,
  ShieldCheck,
  ShoppingBag,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import "./_group.css";

type Panel = "settings" | "password";
type ModalKind = "invite" | "profile" | "support" | "terms" | "about" | "signout" | null;

function RowIcon({ children, tone = "mint" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`teko-icon tone-${tone}`}>{children}</span>;
}

function Toggle({ checked, onClick, label }: { checked: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className={`teko-switch ${checked ? "is-on" : ""}`}
    >
      <span />
    </button>
  );
}

function SettingLine({
  icon,
  title,
  help,
  trailing,
  onClick,
  tone = "mint",
  last = false,
}: {
  icon: React.ReactNode;
  title: string;
  help?: string;
  trailing?: React.ReactNode;
  onClick?: () => void;
  tone?: string;
  last?: boolean;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick();
        }
      }}
      className={`teko-line ${last ? "last" : ""}`}
      aria-label={title}
    >
      <RowIcon tone={tone}>{icon}</RowIcon>
      <span className="teko-line-copy">
        <span className="teko-line-title">{title}</span>
        {help && <span className="teko-line-help">{help}</span>}
      </span>
      {trailing ?? <ChevronRight className="teko-chevron" size={19} />}
    </div>
  );
}

export function SettingsFlow() {
  const [panel, setPanel] = useState<Panel>(() => {
    if (typeof window === "undefined") return "settings";
    return new URLSearchParams(window.location.search).get("screen") === "password" ? "password" : "settings";
  });
  const [modal, setModal] = useState<ModalKind>(null);
  const [notifications, setNotifications] = useState(true);
  const [promotions, setPromotions] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [role, setRole] = useState<"client" | "seller">("client");
  const [profileSaved, setProfileSaved] = useState(false);

  const passwordHint =
    password.length > 0 && password.length < 6
      ? "Choisissez au moins 6 caractères."
      : password.length >= 6 && confirmation && confirmation !== password
        ? "Les mots de passe ne correspondent pas encore."
        : password.length >= 6 && confirmation === password
          ? "Les deux mots de passe correspondent."
          : "";

  const savePassword = () => {
    if (!password || !confirmation) {
      setPasswordMessage("Renseignez les deux champs pour continuer.");
      setPasswordSaved(false);
      return;
    }
    if (password.length < 6) {
      setPasswordMessage("Votre mot de passe doit contenir au moins 6 caractères.");
      setPasswordSaved(false);
      return;
    }
    if (password !== confirmation) {
      setPasswordMessage("Les mots de passe ne correspondent pas. Vérifiez la confirmation.");
      setPasswordSaved(false);
      return;
    }
    setPasswordSaved(true);
    setPasswordMessage("Votre nouveau mot de passe est enregistré pour cette session.");
  };

  const openPanel = (next: Panel) => {
    setPanel(next);
    setPasswordMessage("");
    setPasswordSaved(false);
  };

  const modalCopy: Record<Exclude<ModalKind, null>, { eyebrow: string; title: string; body: string }> = {
    invite: {
      eyebrow: "LE BOUCHE-À-OREILLE TEKO",
      title: "Invitez un ami, gagnez des Teko coins",
      body: "Après le premier achat payé de votre ami et la confirmation de réception, vous recevez 75 Teko coins. Partagez TEKO autour de vous et découvrez les boutiques locales ensemble.",
    },
    profile: {
      eyebrow: "VOTRE COMPTE",
      title: "Informations personnelles",
      body: `Vous gérez votre profil ${role === "client" ? "client" : "vendeur"} dans les paramètres du compte.`,
    },
    support: {
      eyebrow: "NOUS SOMMES À VOTRE ÉCOUTE",
      title: "Contacter le service client",
      body: "Une question sur une commande ou votre boutique ? Ouvrez le centre d’aide TEKO pour nous contacter.",
    },
    terms: {
      eyebrow: "INFORMATIONS LÉGALES",
      title: "Conditions d’utilisation",
      body: "Les conditions d’utilisation de TEKO précisent les règles applicables aux achats, aux ventes et à l’utilisation de la plateforme.",
    },
    about: {
      eyebrow: "À PROPOS",
      title: "TEKO, le commerce local à portée de main",
      body: "TEKO connecte les clients aux boutiques et vendeurs du Togo. Découvrez des produits près de chez vous et faites grandir les commerces de votre communauté.",
    },
    signout: {
      eyebrow: "SESSION",
      title: "Se déconnecter ?",
      body: "Vous pourrez vous reconnecter à tout moment avec votre numéro de téléphone.",
    },
  };

  return (
    <main className="teko-screen">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@500;600;700;800&display=swap');
        .teko-screen {
          --forest:#19352B; --lime:#B9F36A; --canvas:#F7F9FB; --muted:#718078;
          --line:#E6E2D7; --soft:#EAF4D9; --gold:#F2BD53; --white:#fff;
          min-height:100dvh; background:var(--canvas); color:var(--forest);
          font-family:'DM Sans',sans-serif; position:relative; overflow:hidden;
        }
        .teko-screen * { box-sizing:border-box; }
        .teko-header {
          min-height:82px; background:var(--forest); color:white; display:flex; align-items:center;
          padding: max(15px, env(safe-area-inset-top)) max(18px, calc((100vw - 980px)/2));
          gap:16px; border-radius:0 0 25px 25px; position:relative; z-index:1;
        }
        .teko-back { border:0; background:rgba(255,255,255,.1); color:white; width:42px; height:42px;
          border-radius:14px; display:grid; place-items:center; cursor:pointer; transition:transform .18s, background .18s; }
        .teko-back:hover { transform:translateX(-2px); background:rgba(255,255,255,.17); }
        .teko-headcopy { flex:1; text-align:center; margin-right:42px; }
        .teko-headcopy h1 { font:800 18px/1.2 'Manrope',sans-serif; margin:0; letter-spacing:-.35px; }
        .teko-headcopy p { color:rgba(255,255,255,.68); font-size:11px; margin:5px 0 0; letter-spacing:.02em; }
        .teko-main { width:min(100% - 32px, 760px); margin:0 auto; padding:25px 0 42px; }
        .teko-profile {
          background:linear-gradient(110deg,#19352B 0%,#23493A 100%); color:white; border-radius:21px;
          padding:19px 20px; display:flex; align-items:center; gap:14px; margin-bottom:23px;
          box-shadow:0 9px 22px rgba(25,53,43,.11); position:relative; overflow:hidden;
        }
        .teko-profile:after { content:""; width:145px;height:145px;border:1px solid rgba(185,243,106,.2);
          border-radius:50%; position:absolute;right:-55px;top:-78px; box-shadow:0 0 0 22px rgba(185,243,106,.035),0 0 0 45px rgba(185,243,106,.025); }
        .teko-avatar { height:48px;width:48px; flex:0 0 48px; border-radius:16px; display:grid;place-items:center;
          background:var(--lime);color:var(--forest); font:800 15px 'Manrope',sans-serif; }
        .teko-profile-copy { flex:1; position:relative;z-index:1; }
        .teko-profile-copy b { display:block;font:800 15px 'Manrope',sans-serif; }
        .teko-profile-copy span { display:block;color:rgba(255,255,255,.7);font-size:12px;margin-top:4px; }
        .teko-role-switch { display:flex;background:rgba(255,255,255,.1);padding:3px;border-radius:12px;position:relative;z-index:1; }
        .teko-role-switch button { border:0;background:transparent;color:rgba(255,255,255,.7);border-radius:9px;padding:7px 10px;
          font:700 10px 'DM Sans',sans-serif;cursor:pointer; }
        .teko-role-switch button.active { background:var(--lime);color:var(--forest); }
        .teko-section { margin-top:19px; }
        .teko-section-title { font:800 13px 'Manrope',sans-serif; margin:0 0 9px 4px; display:flex;align-items:center;gap:8px; }
        .teko-section-title small { color:var(--muted);font:600 10px 'DM Sans',sans-serif;letter-spacing:.08em;text-transform:uppercase; }
        .teko-card { background:var(--white);border:1px solid rgba(230,226,215,.8);border-radius:18px;padding:0 12px;
          box-shadow:0 4px 14px rgba(33,55,43,.025); overflow:hidden; }
        .teko-line { width:100%; min-height:68px;display:flex;align-items:center;gap:12px;border:0;background:none;
          border-bottom:1px solid var(--line);padding:11px 4px;text-align:left;color:inherit;cursor:pointer;
          font-family:inherit;transition:background .16s; }
        .teko-line:hover { background:#fafcf8; }
        .teko-line.last { border-bottom:0; }
        .teko-icon { flex:0 0 39px;height:39px;border-radius:13px;display:grid;place-items:center; }
        .teko-icon svg { width:19px;height:19px;stroke-width:2.1; }
        .tone-mint { background:#EAF4D9;color:#19352B; }
        .tone-gold { background:#FBF0D7;color:#87601A; }
        .tone-coral { background:#F9E3DC;color:#A84D3D; }
        .tone-blue { background:#E2EEF0;color:#456D74; }
        .tone-forest { background:#19352B;color:#B9F36A; }
        .tone-red { background:#F9E6E2;color:#B24636; }
        .teko-line-copy { flex:1;min-width:0; }
        .teko-line-title { display:block;font-size:13px;font-weight:700;line-height:1.35; }
        .teko-line-help { display:block;color:var(--muted);font-size:11px;line-height:1.4;margin-top:3px; }
        .teko-chevron { color:#9AA59E;flex:none; }
        .teko-switch { width:43px;height:25px;padding:3px;border:0;border-radius:99px;background:#DCE2DD;
          display:flex;align-items:center;cursor:pointer;transition:background .18s;flex:none; }
        .teko-switch span { width:19px;height:19px;border-radius:50%;background:white;box-shadow:0 1px 3px #20382c30;transition:transform .18s; }
        .teko-switch.is-on { background:var(--forest); }
        .teko-switch.is-on span { transform:translateX(18px);background:var(--lime); }
        .teko-notice { margin:10px 2px 0;display:flex;gap:8px;align-items:flex-start;color:#64736B;font-size:10px;line-height:1.5; }
        .teko-notice svg { flex:none;color:#82968B;margin-top:1px; }
        .teko-feature {
          background:#EFF7E5;border:1px solid #DCEBC7;border-radius:18px;padding:15px;display:flex;gap:12px;
          align-items:flex-start;margin-bottom:11px;position:relative;overflow:hidden;
        }
        .teko-feature .teko-icon { flex-basis:39px; }
        .teko-feature-copy { flex:1; }
        .teko-feature-copy strong { display:block;font:800 13px 'Manrope',sans-serif; }
        .teko-feature-copy p { color:#58685E;font-size:11px;line-height:1.5;margin:5px 0 10px;max-width:420px; }
        .teko-feature button { border:0;background:var(--forest);color:white;border-radius:10px;padding:8px 12px;
          font:700 11px 'DM Sans',sans-serif;cursor:pointer; }
        .teko-footer { text-align:center;color:#9AA69F;font-size:10px;margin:25px 0 0; }
        .teko-password-wrap { padding-top:19px;max-width:550px;margin:auto; }
        .teko-form-intro { border:1px solid var(--line);background:white;border-radius:18px;padding:17px 18px;
          display:flex;gap:12px;align-items:flex-start;margin-bottom:23px;box-shadow:0 5px 16px rgba(30,52,42,.035); }
        .teko-form-intro .teko-icon { flex-basis:38px;height:38px; }
        .teko-form-intro strong { display:block;font:800 14px 'Manrope',sans-serif; }
        .teko-form-intro p { color:var(--muted);font-size:11px;line-height:1.5;margin:4px 0 0; }
        .teko-field { margin:0 0 19px; }
        .teko-field label { display:flex;align-items:center;gap:8px;font:700 12px 'Manrope',sans-serif;margin-bottom:8px; }
        .teko-input-wrap { display:flex;align-items:center;gap:10px;background:white;border:1px solid var(--line);
          border-radius:14px;padding:0 13px;min-height:50px;transition:border-color .18s,box-shadow .18s; }
        .teko-input-wrap:focus-within { border-color:#9BBD73;box-shadow:0 0 0 3px rgba(185,243,106,.2); }
        .teko-input-wrap > svg { color:#829087;flex:none; }
        .teko-input-wrap input { flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--forest);
          font:500 14px 'DM Sans',sans-serif; }
        .teko-input-wrap input::placeholder { color:#A1AAA5; }
        .teko-eye { border:0;background:none;color:#849087;display:grid;place-items:center;padding:5px;cursor:pointer; }
        .teko-hint { color:var(--muted);font-size:10px;margin:6px 0 0 3px; }
        .teko-hint.valid { color:#4D7C3A; }
        .teko-hint.invalid { color:#B34E40; }
        .teko-submit { width:100%;height:50px;border:0;border-radius:13px;background:var(--forest);color:white;
          font:800 13px 'Manrope',sans-serif;cursor:pointer;margin-top:3px;display:flex;align-items:center;justify-content:center;gap:8px;
          transition:transform .16s,background .16s; }
        .teko-submit:hover { transform:translateY(-1px);background:#244B3B; }
        .teko-feedback { margin-top:12px;border-radius:12px;padding:11px 13px;font-size:11px;line-height:1.5; }
        .teko-feedback.error { background:#F9E3DC;color:#96483A; }
        .teko-feedback.success { background:#EAF4D9;color:#355C2C; }
        .teko-overlay { position:fixed;inset:0;background:rgba(18,39,31,.42);display:grid;place-items:center;padding:18px;z-index:10;
          animation:tekoFade .18s ease-out; }
        .teko-modal { width:min(100%,420px);background:#fff;border-radius:22px;padding:25px 23px 20px;box-shadow:0 22px 70px rgba(15,37,28,.24);
          position:relative;animation:tekoRise .2s ease-out; }
        .teko-modal-close { position:absolute;right:16px;top:16px;width:34px;height:34px;border:0;border-radius:11px;background:#F1F4F0;
          color:#58665E;display:grid;place-items:center;cursor:pointer; }
        .teko-modal .teko-icon { margin-bottom:17px; }
        .teko-modal-eyebrow { font-size:9px;font-weight:800;letter-spacing:.13em;color:#829087;margin-bottom:8px; }
        .teko-modal h2 { margin:0;font:800 21px/1.2 'Manrope',sans-serif;letter-spacing:-.4px;max-width:320px; }
        .teko-modal p { margin:11px 0 19px;color:#66746C;font-size:12px;line-height:1.65; }
        .teko-modal-actions { display:flex;gap:9px; }
        .teko-modal-actions button { flex:1;border:0;border-radius:12px;padding:12px;font:800 11px 'Manrope',sans-serif;cursor:pointer; }
        .teko-modal-primary { background:var(--forest);color:white; }
        .teko-modal-secondary { background:#EFF3EF;color:#4D5E53; }
        .teko-success-mark { width:20px;height:20px;display:inline-grid;place-items:center;border-radius:50%;background:#C8EDAA;color:#305B29; }
        @keyframes tekoFade { from {opacity:0} to {opacity:1} }
        @keyframes tekoRise { from {opacity:0;transform:translateY(8px)} to {opacity:1;transform:translateY(0)} }
        @media(min-width:760px) {
          .teko-header { min-height:90px; }
          .teko-main { padding-top:29px; }
          .teko-grid { display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start; }
          .teko-section { margin-top:0; }
          .teko-section.preferences { grid-column:1 / -1; }
          .teko-section.preferences .teko-card { display:grid;grid-template-columns:repeat(3,1fr); }
          .teko-section.preferences .teko-line { border-bottom:0;border-right:1px solid var(--line);padding:13px 11px; }
          .teko-section.preferences .teko-line:last-child { border-right:0; }
          .teko-section.preferences .teko-line-help { max-width:140px; }
          .teko-section.account { grid-column:1 / 2; }
          .teko-section.security { grid-column:2 / 3; }
          .teko-feature { margin-top:0; }
          .teko-footer { margin-top:27px; }
        }
        @media(max-width:430px) {
          .teko-header { min-height:72px;padding-left:15px;padding-right:15px; }
          .teko-main { width:calc(100% - 26px);padding-top:18px; }
          .teko-profile { padding:15px;gap:10px; }
          .teko-avatar { width:42px;height:42px;flex-basis:42px;border-radius:14px; }
          .teko-role-switch button { padding:7px 8px;font-size:9px; }
          .teko-line { min-height:65px; }
          .teko-profile-copy b { font-size:13px; }
          .teko-profile-copy span { font-size:10px; }
        }
      `}</style>

      <header className="teko-header">
          <button
          type="button"
          className="teko-back"
          aria-label={panel === "password" ? "Retour aux paramètres" : "Retour"}
          onClick={() => panel === "password" && openPanel("settings")}
        >
          <ArrowLeft size={20} />
        </button>
        <div className="teko-headcopy">
          <h1>{panel === "password" ? "Modifier mon mot de passe" : "Paramètres"}</h1>
          {panel === "settings" && <p>Votre compte TEKO, à votre façon</p>}
        </div>
      </header>

      {panel === "settings" ? (
        <div className="teko-main">
          <div className="teko-profile">
            <div className="teko-avatar"><UserRound size={22} /></div>
            <div className="teko-profile-copy">
              <b>Votre compte TEKO</b>
              <span>{role === "client" ? "Espace client" : "Espace vendeur"}</span>
            </div>
            <div className="teko-role-switch" aria-label="Choisir l’espace">
              <button type="button" className={role === "client" ? "active" : ""} onClick={() => setRole("client")}>Client</button>
              <button type="button" className={role === "seller" ? "active" : ""} onClick={() => setRole("seller")}>Vendeur</button>
            </div>
          </div>

          <div className="teko-grid">
            <section className="teko-section preferences">
              <h2 className="teko-section-title">Préférences <small>à votre rythme</small></h2>
              <div className="teko-card">
                <SettingLine
                  icon={<Bell />}
                  title="Notifications"
                  help="Suivi et informations importantes"
                  trailing={<Toggle checked={notifications} onClick={() => setNotifications(!notifications)} label="Activer les notifications" />}
                />
                <SettingLine
                  icon={<Tag />}
                  title="Offres promotionnelles"
                  help="Recevoir les nouvelles offres TEKO"
                  trailing={<Toggle checked={promotions} onClick={() => setPromotions(!promotions)} label="Activer les offres promotionnelles" />}
                />
                <SettingLine
                  icon={<Languages />}
                  title="Langue"
                  help="Langue de l’application"
                  trailing={<span className="teko-line-title" style={{ color: "#718078", fontSize: 11 }}>Français</span>}
                  last
                />
              </div>
              <p className="teko-notice"><Info size={14} /> Vos préférences sont conservées dans l’application pendant cette session.</p>
            </section>

            <section className="teko-section account">
              <h2 className="teko-section-title">Compte et informations</h2>
              <div className="teko-card">
                <SettingLine icon={<UserRound />} title="Informations personnelles" help="Gérer les détails de votre compte" onClick={() => { setProfileSaved(false); setModal("profile"); }} />
                <SettingLine icon={<FileText />} title="Conditions d’utilisation" onClick={() => setModal("terms")} tone="blue" />
                <SettingLine icon={<Info />} title="À propos de TEKO" onClick={() => setModal("about")} tone="gold" />
                <SettingLine icon={<CircleHelp />} title="Contacter le service client" help="Nous sommes là pour vous aider" onClick={() => setModal("support")} tone="blue" last />
              </div>
            </section>

            <section className="teko-section security">
              <h2 className="teko-section-title">Sécurité</h2>
              <div className="teko-card">
                <SettingLine icon={<LockKeyhole />} title="Modifier mon mot de passe" help="Protégez l’accès à votre compte" onClick={() => openPanel("password")} tone="forest" last />
              </div>
            </section>

            <section className="teko-section" style={{ gridColumn: "1 / -1" }}>
              <div className="teko-feature">
                <RowIcon tone="gold"><Gift /></RowIcon>
                <div className="teko-feature-copy">
                  <strong>Un ami rejoint TEKO, vous y gagnez tous</strong>
                  <p>Recevez 75 Teko coins après le premier achat vérifié de votre ami et la confirmation de réception.</p>
                  <button type="button" onClick={() => setModal("invite")}>Découvrir le parrainage</button>
                </div>
              </div>
              <div className="teko-card">
                <SettingLine icon={<LogOut />} title="Se déconnecter" onClick={() => setModal("signout")} tone="red" last />
              </div>
            </section>
          </div>
          <footer className="teko-footer">TEKO · La marketplace du Togo</footer>
        </div>
      ) : (
        <div className="teko-main">
          <div className="teko-password-wrap">
            <div className="teko-form-intro">
              <RowIcon tone="mint"><ShieldCheck /></RowIcon>
              <div>
                <strong>Choisissez un nouveau mot de passe</strong>
                <p>Pour votre sécurité, utilisez au moins 6 caractères et confirmez votre choix.</p>
              </div>
            </div>
            <div className="teko-field">
              <label htmlFor="teko-new-password"><LockKeyhole size={16} /> Nouveau mot de passe</label>
              <div className="teko-input-wrap">
                <input
                  id="teko-new-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Saisir un nouveau mot de passe"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setPasswordMessage(""); setPasswordSaved(false); }}
                />
                <button className="teko-eye" type="button" aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
              {password.length > 0 && <p className={`teko-hint ${password.length < 6 ? "invalid" : "valid"}`}>{password.length < 6 ? "Au moins 6 caractères sont nécessaires." : "Longueur suffisante."}</p>}
            </div>
            <div className="teko-field">
              <label htmlFor="teko-confirm-password"><LockKeyhole size={16} /> Confirmer le nouveau mot de passe</label>
              <div className="teko-input-wrap">
                <input
                  id="teko-confirm-password"
                  type={showConfirm ? "text" : "password"}
                  placeholder="Saisir à nouveau le mot de passe"
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => { setConfirmation(event.target.value); setPasswordMessage(""); setPasswordSaved(false); }}
                />
                <button className="teko-eye" type="button" aria-label={showConfirm ? "Masquer la confirmation" : "Afficher la confirmation"} onClick={() => setShowConfirm(!showConfirm)}>
                  {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
              {passwordHint && <p className={`teko-hint ${passwordHint.includes("correspondent") ? "valid" : "invalid"}`}>{passwordHint}</p>}
            </div>
            <button className="teko-submit" type="button" onClick={savePassword}>
              {passwordSaved ? <><span className="teko-success-mark"><Check size={13} /></span> Mot de passe modifié</> : "Valider"}
            </button>
            {passwordMessage && <div className={`teko-feedback ${passwordSaved ? "success" : "error"}`} role="status">{passwordMessage}</div>}
            <p className="teko-notice" style={{ marginTop: 15 }}><ShieldCheck size={14} /> Ne partagez jamais votre mot de passe, même avec notre équipe.</p>
          </div>
        </div>
      )}

      {modal && (
        <div className="teko-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          <section className="teko-modal" role="dialog" aria-modal="true" aria-labelledby="teko-modal-title">
            <button type="button" className="teko-modal-close" aria-label="Fermer" onClick={() => setModal(null)}><X size={18} /></button>
            <RowIcon tone={modal === "signout" ? "red" : modal === "invite" ? "gold" : "mint"}>
              {modal === "invite" ? <Gift /> : modal === "profile" ? <PencilLine /> : modal === "support" ? <Mail /> : modal === "signout" ? <LogOut /> : modal === "terms" ? <FileText /> : <ShoppingBag />}
            </RowIcon>
            <div className="teko-modal-eyebrow">{modalCopy[modal].eyebrow}</div>
            <h2 id="teko-modal-title">{modalCopy[modal].title}</h2>
            <p>{modalCopy[modal].body}</p>
            {modal === "profile" && (
              <div style={{ background: "#F7F9FB", borderRadius: 12, padding: "11px 13px", marginBottom: 16, fontSize: 11, color: "#52645A" }}>
                Espace {role === "client" ? "client" : "vendeur"} · Retrouvez ici vos informations de compte.
                {profileSaved && <span style={{ display: "block", marginTop: 8, color: "#4D7C3A" }}>Vos informations sont enregistrées.</span>}
              </div>
            )}
            <div className="teko-modal-actions">
              {modal === "signout" ? (
                <>
                  <button type="button" className="teko-modal-secondary" onClick={() => setModal(null)}>Annuler</button>
                  <button type="button" className="teko-modal-primary" onClick={() => setModal(null)}>Terminer la session</button>
                </>
              ) : modal === "profile" ? (
                <>
                  <button type="button" className="teko-modal-secondary" onClick={() => setModal(null)}>Fermer</button>
                  <button type="button" className="teko-modal-primary" onClick={() => setProfileSaved(true)}>{profileSaved ? "Enregistré" : "Enregistrer"}</button>
                </>
              ) : (
                <button type="button" className="teko-modal-primary" onClick={() => setModal(null)}>{modal === "invite" ? "Compris" : "Fermer"}</button>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
